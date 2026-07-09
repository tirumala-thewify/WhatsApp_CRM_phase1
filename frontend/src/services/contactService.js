import apiClient from "./apiClient.js";

export async function getContacts(filters = {}) {
  const response = await apiClient.get("/contacts/", { params: filters });
  return response.data;
}

export async function createContact(contact) {
  const response = await apiClient.post("/contacts/", contact);
  return response.data;
}

export async function updateContact(contactId, contact) {
  const response = await apiClient.patch(`/contacts/${contactId}/`, contact);
  return response.data;
}

export async function deleteContact(contactId) {
  await apiClient.delete(`/contacts/${contactId}/`);
}

export async function startContactConversation(contactId) {
  const response = await apiClient.post(`/contacts/${contactId}/start-conversation/`);
  return response.data;
}
