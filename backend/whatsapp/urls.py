from django.urls import path

from .views import WhatsAppConfigView, WhatsAppWebhookView


urlpatterns = [
    path("config/", WhatsAppConfigView.as_view(), name="whatsapp-config"),
    path("webhook/", WhatsAppWebhookView.as_view(), name="whatsapp-webhook"),
]
