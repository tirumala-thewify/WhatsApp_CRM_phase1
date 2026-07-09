import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";

import { createAutomation } from "../services/automationService.js";
import { clearTokens } from "../services/tokenStorage.js";

/**
 * Automation Builder Page
 *
 * Nested route-level builder for drafting a new automation from `/automations/new`.
 * The generated payload is submitted through the same automation API as the list page.
 */

const triggerOptions = [
  ["inbound_message_received", "New Message Received", "Any incoming message"],
  ["conversation_created", "Conversation Created", "A new WhatsApp conversation starts"],
  ["contact_created", "Contact Created", "A new contact is added"],
  ["tag_added", "Tag Added", "A tag is added to a contact"],
  ["conversation_status_changed", "Status Changed", "A conversation status changes"],
];

const nodeTemplates = {
  action: {
    label: "Send Message",
    description: "Auto-reply to the customer",
    action: {
      type: "send_message",
      text: "Thank you for your enquiry. Our sales team will contact you shortly.",
    },
  },
  condition: {
    label: "Keyword Match",
    description: "Only continue when message contains price",
    condition: {
      field: "message_text_contains",
      operator: "contains",
      value: "price",
    },
  },
};

function AutomationBuilder() {
  const navigate = useNavigate();

  // Builder state tracks the automation trigger and draft action/condition nodes.
  const [name, setName] = useState("Untitled automation");
  const [triggerType, setTriggerType] = useState("inbound_message_received");
  const [isActive, setIsActive] = useState(false);
  const [nodes, setNodes] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const selectedTrigger = triggerOptions.find(([value]) => value === triggerType) || triggerOptions[0];

  function addNode(type) {
    setNodes((current) => [
      ...current,
      {
        id: Date.now(),
        type,
        ...nodeTemplates[type],
      },
    ]);
  }

  function removeNode(id) {
    setNodes((current) => current.filter((node) => node.id !== id));
  }

  async function saveDraft() {
    setIsSaving(true);
    setError("");
    setMessage("");

    try {
      const conditions = nodes.filter((node) => node.condition).map((node) => node.condition);
      const actions = nodes.filter((node) => node.action).map((node) => node.action);
      await createAutomation({
        name: name.trim() || "Untitled automation",
        description: "Created with the visual automation builder.",
        trigger_type: triggerType,
        conditions_json: conditions,
        actions_json: actions.length > 0 ? actions : [nodeTemplates.action.action],
        is_active: isActive,
      });
      setMessage(isActive ? "Automation saved and activated." : "Draft automation saved.");
      window.setTimeout(() => navigate("/automations"), 700);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        clearTokens();
        navigate("/login", { replace: true });
        return;
      }
      setError(requestError.response?.data?.detail || "Unable to save automation.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="builder-page">
      <header className="builder-topbar">
        <Link className="button button--small" to="/automations">
          Back
        </Link>
        <input
          aria-label="Automation name"
          className="builder-title-input"
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <label className="toggle-label">
          Active
          <input checked={isActive} onChange={(event) => setIsActive(event.target.checked)} type="checkbox" />
        </label>
        <button className="button button--primary" disabled={isSaving} onClick={saveDraft} type="button">
          {isSaving ? "Saving..." : "Save Draft"}
        </button>
      </header>

      <div className="builder-canvas">
        <article className="builder-node trigger-node">
          <span>Trigger</span>
          <h2>{selectedTrigger[1]}</h2>
          <label>
            Trigger type
            <select onChange={(event) => setTriggerType(event.target.value)} value={triggerType}>
              {triggerOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p>{selectedTrigger[2]}</p>
        </article>

        <div className="builder-connector">
          <span />
          <div className="builder-add-menu">
            <button onClick={() => addNode("condition")} type="button">Add Condition</button>
            <button onClick={() => addNode("action")} type="button">Add Action</button>
          </div>
        </div>

        {nodes.map((node) => (
          <article className={`builder-node builder-node--${node.type}`} key={node.id}>
            <span>{node.type}</span>
            <h2>{node.label}</h2>
            <p>{node.description}</p>
            <button className="button button--small" onClick={() => removeNode(node.id)} type="button">
              Remove
            </button>
          </article>
        ))}

        {nodes.length === 0 ? (
          <div className="builder-empty">
            <strong>Add a condition or action</strong>
            <span>Start with a keyword match or an auto-reply action.</span>
          </div>
        ) : null}

        {message ? <p className="form-success">{message}</p> : null}
        {error ? <p className="form-error">{error}</p> : null}
      </div>
    </section>
  );
}

export default AutomationBuilder;
