from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from automations.models import AutomationLog, AutomationRule
from automations.services import run_automations
from contacts.models import Contact
from conversations.models import Conversation, Message
from flows.models import CustomerFlow, FlowRun
from organizations.models import create_organization_for_user
from support.models import Tag
from .dispatching import dispatch_inbound_consumers
from .models import InboundDispatchLog


@patch.dict("os.environ", {"WHATSAPP_SEND_MODE": "mock"}, clear=False)
class InboundConsumerIsolationTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(email="dispatch@example.com", password="test-pass-123")
        self.organization = create_organization_for_user(self.user, "Dispatch Test")
        self.client = APIClient(); self.client.force_authenticate(self.user)
        self.contact = Contact.objects.create(organization=self.organization, phone_number="15550001111")
        self.conversation = Conversation.objects.create(organization=self.organization, contact=self.contact)

    def inbound(self, text="hello", external_id="wamid-inbound"):
        return Message.objects.create(organization=self.organization, conversation=self.conversation, sender_type=Message.SENDER_CONTACT, direction=Message.DIRECTION_INBOUND, text=text, external_message_id=external_id, delivery_status=Message.DELIVERY_DELIVERED)

    def automation(self, active=True):
        return AutomationRule.objects.create(organization=self.organization, name="Welcome Automation", trigger_type=AutomationRule.TRIGGER_INBOUND_MESSAGE_RECEIVED, conditions_json=[], actions_json=[{"type": "send_message", "text": "Automation reply"}], is_active=active)

    def flow(self, steps=None):
        return CustomerFlow.objects.create(organization=self.organization, name="Customer Enquiry", status=CustomerFlow.STATUS_ACTIVE, start_trigger_json={"type": "message_contains", "value": "hello"}, steps_json=steps or [{"type": "send_text", "text": "Flow reply"}, {"type": "end"}])

    def synchronous_automation(self, trigger_type, organization, context):
        run_automations(trigger_type, organization, context)

    def test_active_flow_runs_with_no_active_automation(self):
        self.automation(active=False); self.flow(); message = self.inbound()
        result = dispatch_inbound_consumers(self.organization, self.contact, self.conversation, message)
        self.assertEqual(result["automation"], "skipped"); self.assertEqual(result["flow"], "started")
        self.assertTrue(Message.objects.filter(conversation=self.conversation, direction="outbound", text="Flow reply").exists())

    def test_active_automation_runs_with_no_active_flow(self):
        self.automation(); message = self.inbound()
        with patch("whatsapp.dispatching.enqueue_automations", side_effect=self.synchronous_automation):
            result = dispatch_inbound_consumers(self.organization, self.contact, self.conversation, message)
        self.assertEqual(result, {"automation": "dispatched", "flow": "skipped"})
        self.assertTrue(AutomationLog.objects.filter(rule__name="Welcome Automation", status="success").exists())

    def test_matching_automation_and_flow_both_run(self):
        self.automation(); self.flow(); message = self.inbound()
        with patch("whatsapp.dispatching.enqueue_automations", side_effect=self.synchronous_automation): dispatch_inbound_consumers(self.organization, self.contact, self.conversation, message)
        texts = set(Message.objects.filter(conversation=self.conversation, direction="outbound").values_list("text", flat=True))
        self.assertTrue({"Automation reply", "Flow reply"}.issubset(texts))

    def test_automation_dispatch_exception_does_not_block_flow(self):
        self.automation(); self.flow(); message = self.inbound()
        with patch("whatsapp.dispatching.enqueue_automations", side_effect=RuntimeError("automation queue failed")): result = dispatch_inbound_consumers(self.organization, self.contact, self.conversation, message)
        self.assertEqual(result["automation"], "failed"); self.assertEqual(result["flow"], "started")
        self.assertTrue(InboundDispatchLog.objects.filter(message=message, engine="automation", status="failed").exists())

    def test_flow_exception_does_not_block_automation(self):
        self.automation(); self.flow(); message = self.inbound()
        with patch("whatsapp.dispatching.enqueue_automations", side_effect=self.synchronous_automation), patch("whatsapp.dispatching.trigger_flows_for_inbound", side_effect=RuntimeError("flow failed")):
            result = dispatch_inbound_consumers(self.organization, self.contact, self.conversation, message)
        self.assertEqual(result["automation"], "dispatched"); self.assertEqual(result["flow"], "failed")
        self.assertTrue(AutomationLog.objects.filter(status="success").exists())

    def test_waiting_flow_resumes_while_automations_disabled(self):
        self.automation(active=False)
        self.flow([{"type": "send_text", "text": "Choose"}, {"type": "wait_reply"}, {"type": "add_tag", "tag_name": "Replied"}, {"type": "end"}])
        first = self.inbound(); dispatch_inbound_consumers(self.organization, self.contact, self.conversation, first)
        self.assertEqual(FlowRun.objects.get(contact=self.contact).status, FlowRun.STATUS_WAITING)
        reply = self.inbound("1", "wamid-reply"); result = dispatch_inbound_consumers(self.organization, self.contact, self.conversation, reply)
        self.assertEqual(result["automation"], "skipped"); self.assertEqual(result["flow"], "resumed")
        self.assertTrue(Tag.objects.filter(name="Replied", contacts=self.contact).exists())

    def test_duplicate_message_dispatches_neither_engine_twice(self):
        self.automation(); self.flow(); message = self.inbound()
        with patch("whatsapp.dispatching.enqueue_automations", side_effect=self.synchronous_automation):
            dispatch_inbound_consumers(self.organization, self.contact, self.conversation, message)
            outbound_count = Message.objects.filter(conversation=self.conversation, direction="outbound").count()
            result = dispatch_inbound_consumers(self.organization, self.contact, self.conversation, message)
        self.assertEqual(result, {"automation": "skipped", "flow": "skipped"})
        self.assertEqual(Message.objects.filter(conversation=self.conversation, direction="outbound").count(), outbound_count)

    def simulate(self, text="hello", message_id=""):
        payload = {"conversation_id": self.conversation.id, "text": text}
        if message_id: payload["message_id"] = message_id
        return self.client.post("/api/whatsapp/simulate-inbound/", payload, format="json")

    def test_simulator_starts_flow_without_automation(self):
        self.flow(); response = self.simulate()
        self.assertEqual(response.status_code, 201)
        self.assertTrue(FlowRun.objects.filter(contact=self.contact).exists())
        self.assertTrue(InboundDispatchLog.objects.filter(message_id=response.data["message"]["id"], engine="automation", status="skipped").exists())
        self.assertTrue(InboundDispatchLog.objects.filter(message_id=response.data["message"]["id"], engine="flow", status="dispatched").exists())

    def test_simulator_resumes_waiting_flow(self):
        self.flow([{"type": "send_text", "text": "Choose"}, {"type": "wait_reply"}, {"type": "add_tag", "tag_name": "Simulated Reply"}, {"type": "end"}])
        self.simulate("hello", "sim-start"); response = self.simulate("1", "sim-reply")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(FlowRun.objects.get(contact=self.contact).status, FlowRun.STATUS_COMPLETED)
        self.assertTrue(Tag.objects.filter(name="Simulated Reply", contacts=self.contact).exists())

    def test_simulator_dispatches_active_automation_and_flow(self):
        self.automation(); self.flow(); response = self.simulate()
        self.assertEqual(response.status_code, 201)
        texts = set(Message.objects.filter(conversation=self.conversation, direction="outbound").values_list("text", flat=True))
        self.assertTrue({"Automation reply", "Flow reply"}.issubset(texts))

    def test_simulator_automation_failure_does_not_block_flow(self):
        self.automation(); self.flow()
        with patch("whatsapp.dispatching.run_automations", side_effect=RuntimeError("simulated automation failure")): response = self.simulate()
        self.assertEqual(response.status_code, 201)
        self.assertTrue(Message.objects.filter(conversation=self.conversation, text="Flow reply").exists())
        self.assertTrue(InboundDispatchLog.objects.filter(message_id=response.data["message"]["id"], engine="automation", status="failed").exists())

    def test_simulator_flow_failure_does_not_block_automation(self):
        self.automation(); self.flow()
        with patch("whatsapp.dispatching.trigger_flows_for_inbound", side_effect=RuntimeError("simulated flow failure")): response = self.simulate()
        self.assertEqual(response.status_code, 201)
        self.assertTrue(Message.objects.filter(conversation=self.conversation, text="Automation reply").exists())
        self.assertTrue(InboundDispatchLog.objects.filter(message_id=response.data["message"]["id"], engine="flow", status="failed").exists())

    def test_simulator_duplicate_message_id_executes_neither_twice(self):
        self.automation(); self.flow(); first = self.simulate(message_id="stable-simulation-id")
        outbound_count = Message.objects.filter(conversation=self.conversation, direction="outbound").count()
        second = self.simulate(message_id="stable-simulation-id")
        self.assertEqual(first.status_code, 201); self.assertEqual(second.status_code, 200); self.assertTrue(second.data["duplicate"])
        self.assertEqual(Message.objects.filter(conversation=self.conversation, direction="outbound").count(), outbound_count)

    def test_simulator_always_records_both_engine_dispatch_logs(self):
        response = self.simulate(message_id="logged-simulation")
        self.assertEqual(set(InboundDispatchLog.objects.filter(message_id=response.data["message"]["id"]).values_list("engine", flat=True)), {"automation", "flow"})
