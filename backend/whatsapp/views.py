from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from django.http import HttpResponse

from organizations.models import OrganizationMember
from organizations.permissions import can_manage_settings, get_current_membership

from .models import WhatsAppBusinessConfig
from .serializers import WhatsAppBusinessConfigSerializer
from .webhook import extract_status_events, extract_text_messages, handle_status_event, handle_text_message_event


def get_current_organization(user):
    membership = (
        OrganizationMember.objects.select_related("organization")
        .filter(user=user, status=OrganizationMember.STATUS_ACTIVE)
        .order_by("-joined_at")
        .first()
    )
    return membership.organization if membership else None


class WhatsAppConfigView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        membership = get_current_membership(request.user)
        organization = membership.organization if membership else None
        if organization is None:
            return Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage WhatsApp settings."}, status=status.HTTP_403_FORBIDDEN)

        try:
            config = organization.whatsapp_config
        except WhatsAppBusinessConfig.DoesNotExist:
            return Response({"detail": "WhatsApp config not found."}, status=status.HTTP_404_NOT_FOUND)

        return Response(WhatsAppBusinessConfigSerializer(config).data)

    def post(self, request):
        membership = get_current_membership(request.user)
        organization = membership.organization if membership else None
        if organization is None:
            return Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage WhatsApp settings."}, status=status.HTTP_403_FORBIDDEN)

        if WhatsAppBusinessConfig.objects.filter(organization=organization, is_active=True).exists():
            return Response(
                {"detail": "An active WhatsApp config already exists for this organization."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = WhatsAppBusinessConfigSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        config = serializer.save(organization=organization)
        return Response(WhatsAppBusinessConfigSerializer(config).data, status=status.HTTP_201_CREATED)

    def patch(self, request):
        membership = get_current_membership(request.user)
        organization = membership.organization if membership else None
        if organization is None:
            return Response({"detail": "No active organization found."}, status=status.HTTP_404_NOT_FOUND)
        if not can_manage_settings(membership):
            return Response({"detail": "Only owners and admins can manage WhatsApp settings."}, status=status.HTTP_403_FORBIDDEN)

        try:
            config = organization.whatsapp_config
        except WhatsAppBusinessConfig.DoesNotExist:
            return Response({"detail": "WhatsApp config not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = WhatsAppBusinessConfigSerializer(config, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        config = serializer.save()
        return Response(WhatsAppBusinessConfigSerializer(config).data)


class WhatsAppWebhookView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        mode = request.query_params.get("hub.mode")
        verify_token = request.query_params.get("hub.verify_token")
        challenge = request.query_params.get("hub.challenge")

        token_matches = WhatsAppBusinessConfig.objects.filter(
            webhook_verify_token=verify_token,
            is_active=True,
        ).exists()

        if mode == "subscribe" and verify_token and challenge and token_matches:
            return HttpResponse(challenge, content_type="text/plain", status=200)

        return Response({"detail": "Forbidden"}, status=status.HTTP_403_FORBIDDEN)

    def post(self, request):
        text_events = extract_text_messages(request.data)
        status_events = extract_status_events(request.data)

        for event in text_events:
            handle_text_message_event(event)

        for event in status_events:
            handle_status_event(event)

        return Response({"status": "received"})
