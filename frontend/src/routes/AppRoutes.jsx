import { Navigate, Route, Routes } from "react-router-dom";

import ProtectedRoute from "../components/ProtectedRoute.jsx";
import AppFrame from "../components/AppFrame.jsx";
import Automations from "../pages/Automations.jsx";
import AutomationBuilder from "../pages/AutomationBuilder.jsx";
import Broadcasts from "../pages/Broadcasts.jsx";
import Contacts from "../pages/Contacts.jsx";
import Flows from "../pages/Flows.jsx";
import FlowBuilder from "../pages/FlowBuilder.jsx";
import Inbox from "../pages/Inbox.jsx";
import InviteAccept from "../pages/InviteAccept.jsx";
import MainLayout from "../layouts/MainLayout.jsx";
import Dashboard from "../pages/Dashboard.jsx";
import Login from "../pages/Login.jsx";
import Leads from "../pages/Leads.jsx";
import Pipelines from "../pages/Pipelines.jsx";
import Register from "../pages/Register.jsx";
import Reports from "../pages/Reports.jsx";
import Settings from "../pages/Settings.jsx";

function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<Navigate replace to="/login" />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="invite/accept/:token" element={<InviteAccept />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppFrame />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="contacts" element={<Contacts />} />
            <Route path="leads" element={<Leads />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="pipelines" element={<Pipelines />} />
            <Route path="broadcasts" element={<Broadcasts />} />
            <Route path="automations" element={<Automations />} />
            <Route path="automations/new" element={<AutomationBuilder />} />
            <Route path="flows" element={<Flows />} />
            <Route path="flows/new" element={<FlowBuilder />} />
            <Route path="flows/:flowId/edit" element={<FlowBuilder />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<Settings />} />
            <Route path="settings/organization" element={<Navigate replace to="/settings?tab=profile" />} />
            <Route path="settings/tags" element={<Navigate replace to="/settings?tab=tags" />} />
            <Route path="settings/team" element={<Navigate replace to="/settings?tab=team" />} />
            <Route path="settings/whatsapp" element={<Navigate replace to="/settings?tab=whatsapp" />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}

export default AppRoutes;
