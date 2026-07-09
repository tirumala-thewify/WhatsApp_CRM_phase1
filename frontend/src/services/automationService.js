import apiClient from "./apiClient.js";

export async function getAutomations() {
  const response = await apiClient.get("/automations/");
  return response.data;
}

export async function createAutomation(rule) {
  const response = await apiClient.post("/automations/", rule);
  return response.data;
}

export async function updateAutomation(ruleId, rule) {
  const response = await apiClient.patch(`/automations/${ruleId}/`, rule);
  return response.data;
}

export async function deleteAutomation(ruleId) {
  await apiClient.delete(`/automations/${ruleId}/`);
}

export async function getAutomationLogs() {
  const response = await apiClient.get("/automations/logs/");
  return response.data;
}

export async function simulateInboundMessage(data) {
  const response = await apiClient.post("/automations/simulate-inbound/", data);
  return response.data;
}
