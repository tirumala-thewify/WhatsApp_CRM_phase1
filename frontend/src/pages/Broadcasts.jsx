import { useState } from "react";

/**
 * Broadcasts Page
 *
 * Route-level campaign surface for composing broadcast metadata and reviewing
 * local campaign history placeholders.
 */

function Broadcasts() {
  // Broadcast state is currently local to the route until persisted campaign APIs are wired in.
  const [broadcasts, setBroadcasts] = useState([]);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState({ name: "", audience: "All contacts", message: "" });

  function updateField(event) {
    setFormData((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  function createBroadcast(event) {
    event.preventDefault();
    setBroadcasts((current) => [
      {
        id: Date.now(),
        ...formData,
        status: "Draft",
        sent: 0,
        delivered: 0,
        failed: 0,
        createdAt: new Date().toISOString(),
      },
      ...current,
    ]);
    setFormData({ name: "", audience: "All contacts", message: "" });
    setIsCreating(false);
  }

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <p className="eyebrow">Campaigns</p>
          <h1>Broadcasts</h1>
          <p>Create WhatsApp broadcast drafts and track delivery counters when campaigns are sent.</p>
        </div>
        <button className="button button--primary" onClick={() => setIsCreating(true)} type="button">
          Create Broadcast
        </button>
      </div>

      {isCreating ? (
        <form className="panel contact-form" onSubmit={createBroadcast}>
          <h2>New broadcast</h2>
          <div className="form-grid">
            <label>
              Name
              <input name="name" onChange={updateField} required type="text" value={formData.name} />
            </label>
            <label>
              Audience
              <select name="audience" onChange={updateField} value={formData.audience}>
                <option>All contacts</option>
                <option>Active contacts</option>
                <option>Tagged contacts</option>
              </select>
            </label>
          </div>
          <label>
            Message
            <textarea name="message" onChange={updateField} required rows="4" value={formData.message} />
          </label>
          <div className="actions">
            <button className="button button--primary" type="submit">
              Save Draft
            </button>
            <button className="button" onClick={() => setIsCreating(false)} type="button">
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="list-grid">
        {broadcasts.length === 0 ? (
          <div className="panel empty-state">
            <strong>No broadcasts yet</strong>
            <span>Create a broadcast draft to prepare customer updates or announcements.</span>
          </div>
        ) : null}
        {broadcasts.map((broadcast) => (
          <article className="automation-card" key={broadcast.id}>
            <div>
              <h2>{broadcast.name}</h2>
              <p>{broadcast.message}</p>
              <span className="badge">{broadcast.status}</span>
            </div>
            <div className="broadcast-stats">
              <span>Sent <b>{broadcast.sent}</b></span>
              <span>Delivered <b>{broadcast.delivered}</b></span>
              <span>Failed <b>{broadcast.failed}</b></span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default Broadcasts;
