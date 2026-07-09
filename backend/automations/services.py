import logging

from django.db import transaction
from django.utils import timezone

from conversations.models import Conversation, Message
from organizations.models import OrganizationMember
from realtime.utils import broadcast_inbox_event
from support.models import ContactNote, ConversationNote, Tag
from templates.models import MessageTemplate
from whatsapp.models import WhatsAppBusinessConfig
from whatsapp.sending import WhatsAppSendError, send_whatsapp_template_message, send_whatsapp_text_message

from .models import AutomationLog, AutomationRule


logger = logging.getLogger(__name__)


def run_automations(trigger_type, organization, context):
    rules = AutomationRule.objects.filter(
        organization=organization,
        trigger_type=trigger_type,
        is_active=True,
    )

    for rule in rules:
        safe_context = build_safe_context(context)
        try:
            if not conditions_match(rule.conditions_json, context):
                AutomationLog.objects.create(
                    organization=organization,
                    rule=rule,
                    trigger_type=trigger_type,
                    status=AutomationLog.STATUS_SKIPPED,
                    message="Conditions did not match.",
                    context_json=safe_context,
                )
                continue

            action_count = execute_actions(rule.actions_json, organization, context)
            AutomationLog.objects.create(
                organization=organization,
                rule=rule,
                trigger_type=trigger_type,
                status=AutomationLog.STATUS_SUCCESS,
                message=f"Automation ran successfully. Actions executed: {action_count}.",
                context_json=safe_context,
            )
        except Exception as error:
            logger.exception("Automation failed rule_id=%s trigger_type=%s", rule.id, trigger_type)
            AutomationLog.objects.create(
                organization=organization,
                rule=rule,
                trigger_type=trigger_type,
                status=AutomationLog.STATUS_FAILED,
                message=str(error)[:500],
                context_json=safe_context,
            )


def conditions_match(conditions, context):
    for condition in conditions or []:
        field = condition.get("field")
        operator = condition.get("operator", "equals")
        expected = condition.get("value", "")

        if field == "contact_source":
            actual = getattr(context.get("contact"), "source", "")
            if not compare(actual, expected, operator):
                return False
        elif field == "message_text_contains":
            actual = getattr(context.get("message"), "text", "") or context.get("message_text", "")
            if str(expected).lower() not in str(actual).lower():
                return False
        elif field == "conversation_status":
            actual = getattr(context.get("conversation"), "status", "")
            if not compare(actual, expected, operator):
                return False
        elif field == "contact_has_tag":
            contact = context.get("contact")
            if contact is None or not contact.tags.filter(name__iexact=str(expected)).exists():
                return False
        else:
            return False

    return True


def compare(actual, expected, operator):
    if operator in ["contains", "icontains"]:
        return str(expected).lower() in str(actual).lower()
    return str(actual).lower() == str(expected).lower()


def execute_actions(actions, organization, context):
    executed = 0
    for action in actions or []:
        action_type = action.get("type")
        if action_type == "add_tag":
            add_tag(organization, context, action)
        elif action_type == "assign_agent":
            assign_agent(organization, context, action)
        elif action_type == "update_conversation_status":
            update_conversation_status(organization, context, action)
        elif action_type == "send_message":
            send_message(organization, context, action)
        elif action_type == "send_template":
            send_template(organization, context, action)
        elif action_type == "add_conversation_note":
            add_conversation_note(organization, context, action)
        elif action_type == "add_contact_note":
            add_contact_note(organization, context, action)
        else:
            raise ValueError(f"Unsupported action type: {action_type}.")
        executed += 1
    return executed


def add_tag(organization, context, action):
    contact = require_contact(context)
    tag_name = str(action.get("tag_name", "")).strip()
    if not tag_name:
        raise ValueError("add_tag action requires tag_name.")

    tag, _ = Tag.objects.get_or_create(
        organization=organization,
        name=tag_name,
        defaults={"color": action.get("color") or "#128c7e"},
    )
    contact.tags.add(tag)
    broadcast_inbox_event(organization.id, "contact.tags_updated", contact_id=contact.id)


def assign_agent(organization, context, action):
    conversation = require_conversation(context)
    agent = None
    agent_id = action.get("agent_id") or action.get("user_id")
    agent_email = str(action.get("agent_email", "")).strip()

    memberships = OrganizationMember.objects.select_related("user").filter(
        organization=organization,
        status=OrganizationMember.STATUS_ACTIVE,
    )
    if agent_id:
        membership = memberships.filter(user_id=agent_id).first()
        agent = membership.user if membership else None
    elif agent_email:
        membership = memberships.filter(user__email__iexact=agent_email).first()
        agent = membership.user if membership else None

    if agent is None:
        raise ValueError("assign_agent action requires an active organization member.")

    conversation.assigned_to = agent
    conversation.save(update_fields=["assigned_to", "updated_at"])
    broadcast_inbox_event(
        organization.id,
        "conversation.assigned",
        conversation_id=conversation.id,
        contact_id=conversation.contact_id,
    )


def update_conversation_status(organization, context, action):
    conversation = require_conversation(context)
    next_status = str(action.get("status", "")).strip()
    allowed_statuses = [choice[0] for choice in Conversation.STATUS_CHOICES]
    if next_status not in allowed_statuses:
        raise ValueError("update_conversation_status action has an invalid status.")

    conversation.status = next_status
    conversation.save(update_fields=["status", "updated_at"])
    broadcast_inbox_event(
        organization.id,
        "conversation.status_updated",
        conversation_id=conversation.id,
        contact_id=conversation.contact_id,
    )


def send_message(organization, context, action):
    contact = require_contact(context)
    conversation = context.get("conversation")
    message_text = str(action.get("text", "")).strip()
    if not message_text:
        raise ValueError("send_message action requires text.")

    if conversation is None:
        conversation, _ = Conversation.objects.get_or_create(
            organization=organization,
            contact=contact,
            channel=Conversation.CHANNEL_WHATSAPP,
            status=Conversation.STATUS_OPEN,
        )

    sent_at = timezone.now()
    config = WhatsAppBusinessConfig.objects.filter(organization=organization, is_active=True).first()

    try:
        send_result = send_whatsapp_text_message(
            config=config,
            to_phone_number=contact.phone_number,
            text=message_text,
        )
        delivery_status = Message.DELIVERY_SENT
        external_message_id = send_result.external_message_id
    except WhatsAppSendError as error:
        delivery_status = Message.DELIVERY_FAILED
        external_message_id = ""
        raise ValueError(str(error)) from error
    finally:
        if "delivery_status" in locals():
            message = Message.objects.create(
                organization=organization,
                conversation=conversation,
                sender_type=Message.SENDER_SYSTEM,
                direction=Message.DIRECTION_OUTBOUND,
                message_type=Message.TYPE_TEXT,
                text=message_text,
                external_message_id=external_message_id,
                delivery_status=delivery_status,
                sent_at=sent_at,
            )
            conversation.last_message_at = message.sent_at or message.created_at
            conversation.save(update_fields=["last_message_at", "updated_at"])
            broadcast_inbox_event(
                organization.id,
                "message.created",
                conversation_id=conversation.id,
                message_id=message.id,
                contact_id=contact.id,
                delivery_status=message.delivery_status,
            )


def send_template(organization, context, action):
    contact = require_contact(context)
    conversation = context.get("conversation")
    template = get_approved_template(organization, action)
    parameters = action.get("parameters") or []
    if not isinstance(parameters, list):
        raise ValueError("send_template parameters must be a JSON array.")

    if conversation is None:
        conversation, _ = Conversation.objects.get_or_create(
            organization=organization,
            contact=contact,
            channel=Conversation.CHANNEL_WHATSAPP,
            status=Conversation.STATUS_OPEN,
        )

    message_text = render_template_preview(template, parameters)
    sent_at = timezone.now()
    config = WhatsAppBusinessConfig.objects.filter(organization=organization, is_active=True).first()

    try:
        send_result = send_whatsapp_template_message(
            config=config,
            to_phone_number=contact.phone_number,
            template_name=template.name,
            language=template.language,
            parameters=parameters,
        )
        delivery_status = Message.DELIVERY_SENT
        external_message_id = send_result.external_message_id
    except WhatsAppSendError as error:
        delivery_status = Message.DELIVERY_FAILED
        external_message_id = ""
        raise ValueError(str(error)) from error
    finally:
        if "delivery_status" in locals():
            message = Message.objects.create(
                organization=organization,
                conversation=conversation,
                sender_type=Message.SENDER_AGENT,
                direction=Message.DIRECTION_OUTBOUND,
                message_type=Message.TYPE_TEMPLATE,
                text=message_text,
                external_message_id=external_message_id,
                delivery_status=delivery_status,
                sent_at=sent_at,
            )
            conversation.last_message_at = message.sent_at or message.created_at
            conversation.save(update_fields=["last_message_at", "updated_at"])
            broadcast_inbox_event(
                organization.id,
                "message.created",
                conversation_id=conversation.id,
                message_id=message.id,
                contact_id=contact.id,
                delivery_status=message.delivery_status,
            )


def add_conversation_note(organization, context, action):
    conversation = require_conversation(context)
    note_text = str(action.get("note", "")).strip()
    if not note_text:
        raise ValueError("add_conversation_note action requires note.")

    ConversationNote.objects.create(organization=organization, conversation=conversation, note=note_text)
    broadcast_inbox_event(
        organization.id,
        "conversation.note_created",
        conversation_id=conversation.id,
        contact_id=conversation.contact_id,
    )


def add_contact_note(organization, context, action):
    contact = require_contact(context)
    note_text = str(action.get("note", "")).strip()
    if not note_text:
        raise ValueError("add_contact_note action requires note.")

    ContactNote.objects.create(organization=organization, contact=contact, note=note_text)
    broadcast_inbox_event(organization.id, "contact.note_created", contact_id=contact.id)


def get_approved_template(organization, action):
    template_id = action.get("template_id")
    template_name = str(action.get("template_name", "")).strip()
    language = str(action.get("language", "")).strip().lower()

    templates = MessageTemplate.objects.filter(
        organization=organization,
        status=MessageTemplate.STATUS_APPROVED,
    )
    if template_id:
        template = templates.filter(id=template_id).first()
    else:
        template = templates.filter(name=template_name, language=language).first()

    if template is None:
        raise ValueError("send_template action requires an approved template.")
    return template


def render_template_preview(template, parameters):
    text = template.body_text
    for index, value in enumerate(parameters or [], start=1):
        text = text.replace(f"{{{{{index}}}}}", str(value))
    return text


def require_contact(context):
    contact = context.get("contact")
    if contact is None:
        raise ValueError("This action requires a contact in the automation context.")
    return contact


def require_conversation(context):
    conversation = context.get("conversation")
    if conversation is None:
        raise ValueError("This action requires a conversation in the automation context.")
    return conversation


def build_safe_context(context):
    contact = context.get("contact")
    conversation = context.get("conversation")
    message = context.get("message")
    tag = context.get("tag")

    return {
        "contact_id": getattr(contact, "id", None),
        "contact_source": getattr(contact, "source", ""),
        "conversation_id": getattr(conversation, "id", None),
        "conversation_status": getattr(conversation, "status", ""),
        "message_id": getattr(message, "id", None),
        "message_text_preview": (getattr(message, "text", "") or context.get("message_text", ""))[:120],
        "tag_id": getattr(tag, "id", None),
        "tag_name": getattr(tag, "name", context.get("tag_name", "")),
    }


def build_task_context(context):
    contact = context.get("contact")
    conversation = context.get("conversation")
    message = context.get("message")
    tag = context.get("tag")

    return {
        "contact_id": getattr(contact, "id", None),
        "conversation_id": getattr(conversation, "id", None),
        "message_id": getattr(message, "id", None),
        "message_text": (getattr(message, "text", "") or context.get("message_text", ""))[:1000],
        "tag_id": getattr(tag, "id", None),
        "tag_name": getattr(tag, "name", context.get("tag_name", "")),
        "previous_status": context.get("previous_status", ""),
        "conversation_status": context.get("conversation_status", ""),
    }


def enqueue_automations(trigger_type, organization, context):
    task_context = build_task_context(context)
    try:
        from .tasks import run_automation_task

        run_automation_task.delay(trigger_type, organization.id, task_context)
        logger.info(
            "Queued automation task trigger_type=%s organization_id=%s",
            trigger_type,
            organization.id,
        )
    except Exception as error:
        logger.warning(
            "Celery unavailable; running automation synchronously trigger_type=%s organization_id=%s error=%s",
            trigger_type,
            organization.id,
            error,
        )
        run_automations(trigger_type, organization, context)


def run_automations_on_commit(trigger_type, organization, context):
    transaction.on_commit(lambda: enqueue_automations(trigger_type, organization, context))
