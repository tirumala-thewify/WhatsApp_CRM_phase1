import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cancelFlowRun, deleteFlow, getFlowLogs, getFlowRuns, getFlows, restartFlowRun } from "../services/flowService.js";

function Flows() {
  const [flows, setFlows] = useState([]);
  const [runs, setRuns] = useState([]);
  const [logs, setLogs] = useState({ runId: null, items: [] });
  const [error, setError] = useState("");
  useEffect(() => { Promise.all([getFlows(), getFlowRuns()]).then(([flowItems, runItems]) => { setFlows(flowItems); setRuns(runItems); }).catch(() => setError("Unable to load flows and runs.")); }, []);
  async function remove(id) { await deleteFlow(id); setFlows((items) => items.filter((item) => item.id !== id)); }
  async function cancelRun(id) { try { const updated = await cancelFlowRun(id); setRuns(items => items.map(item => item.id === id ? updated : item)); } catch { setError("Unable to cancel the flow run."); } }
  async function restartRun(id) { try { const result = await restartFlowRun(id); setRuns(items => [result.run, ...items.map(item => item.id === id ? result.previous_run : item)]); } catch { setError("Unable to restart the flow run."); } }
  async function viewLogs(id) { try { setLogs({runId:id,items:await getFlowLogs(id)}); } catch { setError("Unable to load flow logs."); } }
  const activeRuns = runs.filter(run => ["running", "waiting"].includes(run.status));
  const formatDate = value => value ? new Date(value).toLocaleString() : "—";
  return <section className="dashboard-page">
    <div className="dashboard-header"><div><h1>Flows</h1><p>Build stateful, multi-step customer conversation journeys.</p></div><div className="automation-actions"><Link className="button" to="/automations/new">Open Automation Builder</Link><Link className="button button--primary" to="/flows/new">Create Flow</Link></div></div>
    {error ? <p className="form-error">{error}</p> : null}
    {!flows.length ? <div className="panel empty-state"><strong>No flows created yet</strong><span>Create a flow journey, or open Automations for trigger-condition-action rules.</span><Link className="button button--primary" to="/flows/new">Create Flow</Link><Link className="button" to="/automations/new">Open Automation Builder</Link></div> : <div className="list-grid">{flows.map((flow) => <article className="automation-card" key={flow.id}><div><h2>{flow.name}</h2><p>{flow.description || "No description"}</p><span className={`badge badge--${flow.status === "active" ? "success" : "neutral"}`}>{flow.status}</span></div><div className="automation-actions"><Link className="button button--small" to={`/flows/${flow.id}/edit`}>Edit</Link><button className="button button--small" onClick={() => remove(flow.id)} type="button">Delete</button></div></article>)}</div>}
    <section className="panel"><h2>Active and waiting runs</h2>{!activeRuns.length ? <p>No active customer flow runs.</p> : <div className="list-grid">{activeRuns.map(run => <article className="automation-card" key={run.id}><div><h3>{run.flow_name}</h3><p>{run.contact_name || run.contact_phone || `Contact ${run.contact}`}</p><p>Step {run.current_step + 1} · {run.status}{run.is_legacy ? " · Legacy journey" : ""}</p><small>Started {formatDate(run.started_at)} · Last activity {formatDate(run.updated_at)}</small></div><div className="automation-actions"><button className="button button--small" onClick={()=>restartRun(run.id)} type="button">Restart</button><button className="button button--small" onClick={()=>cancelRun(run.id)} type="button">Cancel</button><button className="button button--small" onClick={()=>viewLogs(run.id)} type="button">View logs</button></div></article>)}</div>}</section>
    {logs.runId ? <section className="panel"><div className="dashboard-header"><h2>Run {logs.runId} logs</h2><button className="button button--small" onClick={()=>setLogs({runId:null,items:[]})} type="button">Close</button></div>{logs.items.map(log=><p key={log.id}><strong>{log.status}</strong> · Step {log.step_index + 1} · {log.step_type} — {log.message || formatDate(log.created_at)}</p>)}</section> : null}
  </section>;
}
export default Flows;
