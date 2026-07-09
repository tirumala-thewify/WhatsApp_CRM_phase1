import { Link } from "react-router-dom";
import { useState } from "react";

/**
 * Flows Page
 *
 * Route-level placeholder for WhatsApp flow journeys and the entry point into
 * automation-style flow creation.
 */

function Flows() {
  // Flow drafts are local placeholders while the flow builder module is evolving.
  const [flows, setFlows] = useState([]);

  function createFlow() {
    setFlows((current) => [
      {
        id: Date.now(),
        name: `New flow ${current.length + 1}`,
        description: "Draft customer journey flow.",
        status: "Draft",
        updatedAt: new Date().toISOString(),
      },
      ...current,
    ]);
  }

  return (
    <section className="dashboard-page">
      <div className="dashboard-header">
        <div>
          <p className="eyebrow">Flows <span className="nav-badge">BETA</span></p>
          <h1>Flows</h1>
          <p>Design customer journeys. This beta surface is ready for local demo navigation.</p>
        </div>
        <button className="button button--primary" onClick={createFlow} type="button">
          Create Flow
        </button>
      </div>

      {flows.length === 0 ? (
        <div className="panel empty-state">
          <strong>No flows created yet</strong>
          <span>Create a beta flow draft or use Automations for production rules today.</span>
          <Link className="button" to="/automations/new">
            Open Automation Builder
          </Link>
        </div>
      ) : (
        <div className="list-grid">
          {flows.map((flow) => (
            <article className="automation-card" key={flow.id}>
              <div>
                <h2>{flow.name}</h2>
                <p>{flow.description}</p>
                <span className="badge">{flow.status}</span>
              </div>
              <span>{new Date(flow.updatedAt).toLocaleString()}</span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default Flows;
