import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { getAnalyticsSummary, getMessagesAnalytics } from "../services/analyticsService.js";
import { getCurrentUser, logout } from "../services/authService.js";
import { clearTokens } from "../services/tokenStorage.js";

/**
 * Dashboard Page
 *
 * Route-level SaaS overview for analytics cards, charts, quick actions,
 * and current-user session controls.
 */

const metricCards = [
  { key: "open_conversations", label: "Active Conversations", helper: "No change vs yesterday", icon: "IC" },
  { key: "new_contacts_today", label: "New Contacts Today", helper: "No change vs yesterday", icon: "NC" },
  { key: "open_deals_value", label: "Open Deals Value", prefix: "$", helper: "0 open deals", icon: "$" },
  { key: "outbound_messages_today", label: "Messages Sent Today", helper: "No change vs yesterday", icon: "MS" },
];

const quickActions = [
  ["New Contact", "/contacts", "NC"],
  ["New Deal", "/pipelines", "ND"],
  ["New Broadcast", "/broadcasts", "NB"],
  ["New Automation", "/automations/new", "NA"],
];

const conversationRanges = [7, 30, 90];

function hasConversationActivity(data) {
  return (data || []).some((item) => item.total > 0);
}

function maxConversationCount(data) {
  return Math.max(1, ...(data || []).map((item) => item.total || 0));
}

function Dashboard() {
  const navigate = useNavigate();

  // Dashboard state combines authenticated user context and analytics summary data.
  const [user, setUser] = useState(null);
  const [summary, setSummary] = useState(null);
  const [conversationRange, setConversationRange] = useState(30);
  const [conversationAnalytics, setConversationAnalytics] = useState([]);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [isLoadingConversationAnalytics, setIsLoadingConversationAnalytics] = useState(true);
  const [error, setError] = useState("");
  const [conversationError, setConversationError] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadDashboard() {
      try {
        const currentUser = await getCurrentUser();
        if (isMounted) {
          setUser(currentUser);
        }
      } catch {
        clearTokens();
        if (isMounted) {
          navigate("/login", { replace: true });
        }
        return;
      }

      try {
        const summaryData = await getAnalyticsSummary();
        if (isMounted) {
          setSummary(summaryData);
        }
      } catch (requestError) {
        if (requestError.response?.status === 401) {
          clearTokens();
          if (isMounted) {
            navigate("/login", { replace: true });
          }
          return;
        }
        if (isMounted) {
          setError("Unable to load dashboard analytics.");
        }
      } finally {
        if (isMounted) {
          setIsLoadingSummary(false);
        }
      }
    }

    loadDashboard();

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  useEffect(() => {
    let isActiveRequest = true;

    async function loadConversationAnalytics() {
      setConversationError("");
      setIsLoadingConversationAnalytics(true);

      try {
        const analytics = await getMessagesAnalytics(conversationRange);
        if (isActiveRequest) {
          setConversationAnalytics(analytics.daily_by_direction || analytics.daily_range || []);
        }
      } catch (requestError) {
        if (requestError.response?.status === 401) {
          clearTokens();
          if (isActiveRequest) {
            navigate("/login", { replace: true });
          }
          return;
        }
        if (isActiveRequest) {
          setConversationError("Unable to load conversation analytics.");
          setConversationAnalytics([]);
        }
      } finally {
        if (isActiveRequest) {
          setIsLoadingConversationAnalytics(false);
        }
      }
    }

    // The selected range drives both the active segmented control and the API query for message analytics.
    loadConversationAnalytics();

    return () => {
      isActiveRequest = false;
    };
  }, [conversationRange, navigate]);

  async function handleLogout() {
    setError("");

    try {
      await logout();
    } catch {
      clearTokens();
      setError("Session ended locally. The server could not confirm logout.");
    } finally {
      navigate("/login", { replace: true });
    }
  }

  return (
    <section className="dashboard-page dashboard-page--home">
      <div className="dashboard-header">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h1>Dashboard</h1>
          <p>Live analytics across conversations, contacts, deals, broadcasts, and automations.</p>
        </div>
        <button className="button" onClick={handleLogout} type="button">
          Logout
        </button>
      </div>

      <div className="dashboard-summary-panel">
        {isLoadingSummary ? <p className="dashboard-loading">Loading summary...</p> : null}
        {!isLoadingSummary && summary ? (
          <div className="summary-grid">
            {metricCards.map(({ key, label, prefix = "", helper, icon }) => (
              <div className="summary-card" key={key}>
                <div className="summary-card__header">
                  <span>{label}</span>
                  <small aria-hidden="true">{icon}</small>
                </div>
                <strong>{prefix}{summary[key] ?? 0}</strong>
                <small>{helper}</small>
              </div>
            ))}
          </div>
        ) : null}
        {error ? <p className="form-error">{error}</p> : null}
      </div>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Quick Actions</h2>
          <p>Jump into common CRM workflows.</p>
        </div>
        <div className="quick-action-grid">
        {quickActions.map(([label, to, icon]) => (
          <Link className="quick-action-card" key={to} to={to}>
            <small aria-hidden="true">{icon}</small>
            <span>{label}</span>
          </Link>
        ))}
        </div>
      </section>

      <div className="dashboard-chart-grid">
        <article className="panel chart-panel chart-panel--wide">
          <div className="panel-heading">
            <div>
              <h2>Conversations Over Time</h2>
              <p>Daily message volume by direction</p>
            </div>
            <div className="segmented-control">
              {conversationRanges.map((range) => (
                <button
                  aria-pressed={conversationRange === range}
                  className={conversationRange === range ? "active" : undefined}
                  key={range}
                  onClick={() => setConversationRange(range)}
                  type="button"
                >
                  {range} days
                </button>
              ))}
            </div>
          </div>
          {isLoadingConversationAnalytics ? <p className="dashboard-loading">Loading conversation analytics...</p> : null}
          {conversationError ? <p className="form-error">{conversationError}</p> : null}
          {!isLoadingConversationAnalytics && !conversationError && hasConversationActivity(conversationAnalytics) ? (
            <div className="conversation-chart" aria-label={`Conversation message volume for the last ${conversationRange} days`}>
              {conversationAnalytics.map((item) => {
                const maxCount = maxConversationCount(conversationAnalytics);
                const inboundWidth = `${((item.inbound || 0) / maxCount) * 100}%`;
                const outboundWidth = `${((item.outbound || 0) / maxCount) * 100}%`;

                return (
                  <div className="conversation-chart__row" key={item.date}>
                    <span>{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                    <div className="conversation-chart__bars">
                      <i className="conversation-chart__bar conversation-chart__bar--inbound" style={{ width: inboundWidth }} />
                      <i className="conversation-chart__bar conversation-chart__bar--outbound" style={{ width: outboundWidth }} />
                    </div>
                    <strong>{item.total || 0}</strong>
                  </div>
                );
              })}
            </div>
          ) : null}
          {!isLoadingConversationAnalytics && !conversationError && !hasConversationActivity(conversationAnalytics) ? (
            <div className="chart-empty">
              <span className="chart-empty__icon" aria-hidden="true">CT</span>
              <strong>No message activity in this range</strong>
              <span>Send or receive messages to start populating this chart.</span>
            </div>
          ) : null}
        </article>

        <article className="panel chart-panel">
          <h2>Pipeline Value</h2>
          <p>Open deals by stage</p>
          <div className="chart-empty">
            <span className="chart-empty__icon" aria-hidden="true">PV</span>
            <strong>No open deals yet</strong>
            <span>Create deals in Pipelines to see stage breakdowns here.</span>
          </div>
        </article>

        <article className="panel chart-panel chart-panel--full">
          <h2>Average First Response Time</h2>
          <p>Minutes to reply to a customer's first unreplied message, by weekday.</p>
          <div className="chart-empty">
            <span className="chart-empty__icon" aria-hidden="true">RT</span>
            <strong>No replies recorded yet</strong>
            <span>This chart fills in as you reply to customer messages.</span>
          </div>
        </article>
      </div>

      <p className="signed-in-copy">Signed in as {user?.email || "loading..."}</p>
    </section>
  );
}

export default Dashboard;
