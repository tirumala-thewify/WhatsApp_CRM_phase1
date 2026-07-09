import os

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from conversations.models import Conversation, Message
from conversations.serializers import MessageSerializer
from organizations.models import OrganizationMember
from organizations.permissions import can_manage_settings, get_current_membership
from realtime.utils import broadcast_inbox_event

from .models import AutomationLog, AutomationRule
from .serializers import AutomationLogSerializer, AutomationRuleSerializer
from .services import enqueue_automations


class SimulateInboundMessageSerializer(serializers.Serializer):
    conversation_id = serializers.IntegerField(required=True)
    text = serializers.CharField(required=True, allow_blank=False, max_length=4096)

    def validate_text(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Inbound message text is required.")
        return value


def get_current_organization(user):
    membership = (
        OrganizationMember.objects.select_related("organization")
        .filter(user=user, status=OrganizationMember.STATUS_ACTIVE)
        .order_by("-joined_at")
        .first()
    )
    return membership.organization if membership else None


def get_rules_for_user(user):
    organization = get_current_organization(user)
    if organization is None:
        return None, AutomationRule.objects.none()

    return organization, AutomationRule.objects.filter(organization=organization)


class AutomationRuleListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        membership = get_current_membership(request.user)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage automations."}, status=status.HTTP_403_FORBIDDEN)
        organization, rules = get_rules_for_user(request.user)
        if organization is None:
            return Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)

        return Response(AutomationRuleSerializer(rules, many=True).data)

    def post(self, request):
        membership = get_current_membership(request.user)
        organization = membership.organization if membership else None
        if organization is None:
            return Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage automations."}, status=status.HTTP_403_FORBIDDEN)

        serializer = AutomationRuleSerializer(data=request.data, context={"organization": organization})
        serializer.is_valid(raise_exception=True)
        rule = serializer.save(organization=organization, created_by=request.user)
        return Response(AutomationRuleSerializer(rule).data, status=status.HTTP_201_CREATED)


class AutomationRuleDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_rule(self, request, rule_id):
        organization, rules = get_rules_for_user(request.user)
        if organization is None:
            return None, Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)

        try:
            return rules.get(id=rule_id), None
        except AutomationRule.DoesNotExist:
            return None, Response({"detail": "Automation rule not found."}, status=status.HTTP_404_NOT_FOUND)

    def get(self, request, rule_id):
        membership = get_current_membership(request.user)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage automations."}, status=status.HTTP_403_FORBIDDEN)
        rule, error_response = self.get_rule(request, rule_id)
        if error_response:
            return error_response
        return Response(AutomationRuleSerializer(rule).data)

    def patch(self, request, rule_id):
        membership = get_current_membership(request.user)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage automations."}, status=status.HTTP_403_FORBIDDEN)
        rule, error_response = self.get_rule(request, rule_id)
        if error_response:
            return error_response

        serializer = AutomationRuleSerializer(rule, data=request.data, partial=True, context={"organization": rule.organization})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, rule_id):
        membership = get_current_membership(request.user)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage automations."}, status=status.HTTP_403_FORBIDDEN)
        rule, error_response = self.get_rule(request, rule_id)
        if error_response:
            return error_response

        rule.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AutomationLogListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        membership = get_current_membership(request.user)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage automations."}, status=status.HTTP_403_FORBIDDEN)
        organization = get_current_organization(request.user)
        if organization is None:
            return Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)

        logs = AutomationLog.objects.select_related("rule").filter(organization=organization)[:100]
        return Response(AutomationLogSerializer(logs, many=True).data)


class AutomationSimulateInboundMessageView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not settings.DEBUG and os.environ.get("WHATSAPP_SEND_MODE", "mock").lower() != "mock":
            return Response(
                {"detail": "Inbound simulation is available only in local/developer mode."},
                status=status.HTTP_403_FORBIDDEN,
            )

        membership = get_current_membership(request.user)
        organization = membership.organization if membership else None
        if organization is None:
            return Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can simulate inbound messages."}, status=status.HTTP_403_FORBIDDEN)

        serializer = SimulateInboundMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            conversation = Conversation.objects.select_related("contact").get(
                id=serializer.validated_data["conversation_id"],
                organization=organization,
            )
        except Conversation.DoesNotExist:
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)

        with transaction.atomic():
            message = Message.objects.create(
                organization=organization,
                conversation=conversation,
                sender_type=Message.SENDER_CONTACT,
                direction=Message.DIRECTION_INBOUND,
                message_type=Message.TYPE_TEXT,
                text=serializer.validated_data["text"],
                external_message_id=f"dev-inbound-{timezone.now().timestamp()}-{conversation.id}",
                delivery_status=Message.DELIVERY_DELIVERED,
                sent_at=timezone.now(),
            )
            conversation.last_message_at = message.sent_at or message.created_at
            conversation.save(update_fields=["last_message_at", "updated_at"])

            automation_context = {
                "contact": conversation.contact,
                "conversation": conversation,
                "message": message,
                "message_text": message.text,
            }

        enqueue_automations(
            AutomationRule.TRIGGER_INBOUND_MESSAGE_RECEIVED,
            organization,
            automation_context,
        )

        broadcast_inbox_event(
            organization.id,
            "message.created",
            conversation_id=conversation.id,
            message_id=message.id,
            contact_id=conversation.contact_id,
            delivery_status=message.delivery_status,
        )

        return Response(
            {
                "detail": "Inbound message simulated.",
                "message": MessageSerializer(message, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )
