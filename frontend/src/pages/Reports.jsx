import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  getAgentsAnalytics,
  getAutomationsAnalytics,
  getConversationsAnalytics,
  getMessagesAnalytics,
} from "../services/analyticsService.js";
import { clearTokens } from "../services/tokenStorage.js";

/**
 * Reports Page
 *
 * Route-level analytics screen for conversation trends, channel breakdowns,
 * and operational performance summaries.
 */

function titleize(value) {
  return String(value || "-").replaceAll("_", " ");
}

function maxCount(items) {
  return Math.max(1, ...items.map((item) => item.count || 0));
}

function BarList({ items }) {
  const max = maxCount(items);
  return (
    <div className="bar-list">
      {items.map((item) => (
        <div className="bar-row" key={item.label}>
          <span>{titleize(item.label)}</span>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${((item.count || 0) / max) * 100}%` }} />
          </div>
          <strong>{item.count || 0}</strong>
        </div>
      ))}
    </div>
  );
}

function objectToItems(value = {}) {
  return Object.entries(value).map(([label, count]) => ({ label, count }));
}

function Reports() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState(null);
  const [conversations, setConversations] = useState(null);
  const [agents, setAgents] = useState(null);
  const [automations, setAutomations] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadReports() {
      setIsLoading(true);
      setError("");
      try {
        const [messageData, conversationData, agentData, automationData] = await Promise.all([
          getMessagesAnalytics(),
          getConversationsAnalytics(),
          getAgentsAnalytics(),
          getAutomationsAnalytics(),
        ]);
        setMessages(messageData);
        setConversations(conversationData);
        setAgents(agentData);
        setAutomations(automationData);
      } catch (requestError) {
        if (requestError.response?.status === 401) {
          clearTokens();
          navigate("/login", { replace: true });
          return;
        }
        setError("Unable to load reports.");
      } finally {
        setIsLoading(false);
      }
    }

    loadReports();
  }, [navigate]);

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <p className="eyebrow">Reports</p>
          <h1>Analytics</h1>
        </div>
        <Link className="button" to="/dashboard">
          Dashboard
        </Link>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {isLoading ? <p>Loading reports...</p> : null}

      {!isLoading ? (
        <div className="reports-grid">
          <section className="panel report-panel">
            <h2>Messages by Direction</h2>
            <BarList items={objectToItems(messages?.by_direction)} />
          </section>

          <section className="panel report-panel">
            <h2>Messages by Type</h2>
            <BarList items={objectToItems(messages?.by_message_type)} />
          </section>

          <section className="panel report-panel">
            <h2>Delivery Status</h2>
            <BarList items={objectToItems(messages?.by_delivery_status)} />
          </section>

          <section className="panel report-panel">
            <h2>Messages Last 7 Days</h2>
            <BarList items={(messages?.daily_last_7_days || []).map((row) => ({ label: row.date, count: row.count }))} />
          </section>

          <section className="panel report-panel">
            <h2>Conversations by Status</h2>
            <BarList items={objectToItems(conversations?.by_status)} />
          </section>

          <section className="panel report-panel">
            <h2>Conversation Assignment</h2>
            <BarList items={objectToItems(conversations?.assignment)} />
          </section>

          <section className="panel report-panel">
            <h2>New Conversations</h2>
            <BarList items={(conversations?.new_daily_last_7_days || []).map((row) => ({ label: row.date, count: row.count }))} />
          </section>

          <section className="panel report-panel">
            <h2>Automations by Status</h2>
            <BarList items={objectToItems(automations?.by_status)} />
          </section>

          <section className="panel report-panel report-panel--wide">
            <h2>Agents</h2>
            <div className="table-wrap">
              <table className="contacts-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Assigned Conversations</th>
                    <th>Messages Sent</th>
                  </tr>
                </thead>
                <tbody>
                  {(agents?.agents || []).map((agent) => (
                    <tr key={agent.user_id}>
                      <td>{agent.email}</td>
                      <td>{agent.role}</td>
                      <td>{agent.assigned_conversations}</td>
                      <td>{agent.messages_sent ?? "Not tracked"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="auth-note">{agents?.messages_sent_note}</p>
          </section>

          <section className="panel report-panel report-panel--wide">
            <h2>Latest Automation Failures</h2>
            {(automations?.latest_failed_logs || []).length === 0 ? <p>No failed automation logs.</p> : null}
            {(automations?.latest_failed_logs || []).length > 0 ? (
              <div className="table-wrap">
                <table className="contacts-table">
                  <thead>
                    <tr>
                      <th>Rule</th>
                      <th>Trigger</th>
                      <th>Message</th>
                      <th>Created At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {automations.latest_failed_logs.map((log) => (
                      <tr key={log.id}>
                        <td>{log.rule_name}</td>
                        <td>{log.trigger_type}</td>
                        <td>{log.message}</td>
                        <td>{new Date(log.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </section>
  );
}

export default Reports;
