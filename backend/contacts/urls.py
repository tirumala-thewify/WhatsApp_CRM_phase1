from django.urls import path

from .views import ContactDetailView, ContactListCreateView, ContactStartConversationView
from support.views import ContactNotesView, ContactTagsView


urlpatterns = [
    path("", ContactListCreateView.as_view(), name="contact-list-create"),
    path("<int:contact_id>/start-conversation/", ContactStartConversationView.as_view(), name="contact-start-conversation"),
    path("<int:contact_id>/notes/", ContactNotesView.as_view(), name="contact-notes"),
    path("<int:contact_id>/tags/", ContactTagsView.as_view(), name="contact-tags"),
    path("<int:contact_id>/", ContactDetailView.as_view(), name="contact-detail"),
]
