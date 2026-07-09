import { useMemo, useState } from "react";

/**
 * Pipelines Page
 *
 * Route-level sales pipeline board with local demo stages, deal cards,
 * and pipeline value totals.
 */

const defaultStages = ["New", "Qualified", "Proposal", "Won"];

function Pipelines() {
  // Pipeline board state tracks stages and deals for local interactions.
  const [deals, setDeals] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ title: "", value: "", stage: "New", contact: "" });

  const totals = useMemo(
    () =>
      defaultStages.map((stage) => ({
        stage,
        deals: deals.filter((deal) => deal.stage === stage),
      })),
    [deals],
  );

  function updateField(event) {
    setFormData((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  function createDeal(event) {
    event.preventDefault();
    setDeals((current) => [
      ...current,
      {
        id: Date.now(),
        title: formData.title,
        value: Number(formData.value || 0),
        stage: formData.stage,
        contact: formData.contact,
      },
    ]);
    setFormData({ title: "", value: "", stage: "New", contact: "" });
    setShowForm(false);
  }

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <p className="eyebrow">CRM</p>
          <h1>Pipelines</h1>
          <p>Track deals by stage and keep sales work visible for demo and local testing.</p>
        </div>
        <button className="button button--primary" onClick={() => setShowForm(true)} type="button">
          New Deal
        </button>
      </div>

      {showForm ? (
        <form className="panel contact-form" onSubmit={createDeal}>
          <h2>Create deal</h2>
          <div className="form-grid">
            <label>
              Deal name
              <input name="title" onChange={updateField} required type="text" value={formData.title} />
            </label>
            <label>
              Value
              <input min="0" name="value" onChange={updateField} type="number" value={formData.value} />
            </label>
            <label>
              Stage
              <select name="stage" onChange={updateField} value={formData.stage}>
                {defaultStages.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Contact
              <input name="contact" onChange={updateField} type="text" value={formData.contact} />
            </label>
          </div>
          <div className="actions">
            <button className="button button--primary" type="submit">
              Save Deal
            </button>
            <button className="button" onClick={() => setShowForm(false)} type="button">
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="pipeline-board">
        {totals.map(({ stage, deals: stageDeals }) => (
          <article className="pipeline-stage" key={stage}>
            <header>
              <h2>{stage}</h2>
              <span>{stageDeals.length}</span>
            </header>
            {stageDeals.length === 0 ? (
              <div className="empty-state compact">
                <strong>No deals</strong>
                <span>New opportunities in this stage will appear here.</span>
              </div>
            ) : (
              stageDeals.map((deal) => (
                <div className="deal-card" key={deal.id}>
                  <strong>{deal.title}</strong>
                  <span>{deal.contact || "No contact linked"}</span>
                  <b>${deal.value.toLocaleString()}</b>
                </div>
              ))
            )}
          </article>
        ))}
      </div>

      <div className="dashboard-chart-grid">
        <article className="panel chart-panel">
          <h2>Pipeline Analytics</h2>
          <p>Total open value by stage.</p>
          <div className="chart-empty">
            <strong>${deals.reduce((sum, deal) => sum + deal.value, 0).toLocaleString()}</strong>
            <span>{deals.length === 0 ? "Create a deal to populate analytics." : "Open deal value"}</span>
          </div>
        </article>
        <article className="panel chart-panel">
          <h2>Stage Settings</h2>
          <p>Default stages are enabled for this foundation UI.</p>
          <div className="tag-list">
            {defaultStages.map((stage) => (
              <span className="tag-pill" key={stage}>{stage}</span>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}

export default Pipelines;
