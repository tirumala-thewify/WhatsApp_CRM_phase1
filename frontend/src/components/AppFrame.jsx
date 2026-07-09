// import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
// import { useEffect, useMemo, useState } from "react";

// import { getCurrentOrganization } from "../services/organizationService.js";
// import { clearTokens } from "../services/tokenStorage.js";
// import { useNotifications } from "./NotificationProvider.jsx";
// import ToastStack from "./ToastStack.jsx";

// const primaryLinks = [
//   { label: "Dashboard", to: "/dashboard", roles: ["owner", "admin", "agent"], icon: "grid" },
//   { label: "Inbox", to: "/inbox", roles: ["owner", "admin", "agent"], icon: "chat" },
//   { label: "Contacts", to: "/contacts", roles: ["owner", "admin", "agent"], icon: "users" },
//   { label: "Pipelines", to: "/pipelines", roles: ["owner", "admin", "agent"], icon: "pipeline" },
//   { label: "Broadcasts", to: "/broadcasts", roles: ["owner", "admin"], icon: "broadcast" },
//   { label: "Automations", to: "/automations", roles: ["owner", "admin"], icon: "bolt" },
//   { label: "Flows", to: "/flows", roles: ["owner", "admin"], icon: "flow", badge: "BETA" },
//   { label: "Settings", to: "/settings?tab=whatsapp", roles: ["owner", "admin"], icon: "settings" },
// ];

// function AppFrame() {
//   const navigate = useNavigate();
//   const location = useLocation();
//   const { notifications, clearNotifications } = useNotifications();
//   const [organization, setOrganization] = useState(null);
//   const [role, setRole] = useState("agent");
//   const [isSidebarOpen, setIsSidebarOpen] = useState(false);
//   const [isNotificationOpen, setIsNotificationOpen] = useState(false);

//   useEffect(() => {
//     let isMounted = true;

//     getCurrentOrganization()
//       .then((data) => {
//         if (!isMounted) return;
//         setOrganization(data);
//         setRole(data.current_user_role || "agent");
//       })
//       .catch((error) => {
//         if (error.response?.status === 401) {
//           clearTokens();
//           navigate("/login", { replace: true });
//         }
//       });

//     return () => {
//       isMounted = false;
//     };
//   }, [navigate]);

//   useEffect(() => {
//     setIsSidebarOpen(false);
//   }, [location.pathname]);

//   const visiblePrimaryLinks = useMemo(
//     () => primaryLinks.filter(({ roles }) => roles.includes(role)),
//     [role],
//   );

//   function renderIcon(icon) {
//     const icons = {
//       grid: "D",
//       chat: "I",
//       users: "C",
//       pipeline: "P",
//       broadcast: "B",
//       bolt: "A",
//       flow: "F",
//       settings: "S",
//     };
//     return <span className="app-nav__icon" aria-hidden="true">{icons[icon] || "-"}</span>;
//   }

//   function renderNavLink({ label, to, icon, badge }) {
//     return (
//       <NavLink
//         className={({ isActive }) =>
//           isActive || (label === "Settings" && location.pathname.startsWith("/settings"))
//             ? "app-nav__link app-nav__link--active"
//             : "app-nav__link"
//         }
//         key={to}
//         to={to}
//       >
//         <span>
//           {renderIcon(icon)}
//           {label}
//         </span>
//         {badge ? <small className="nav-badge">{badge}</small> : null}
//       </NavLink>
//     );
//   }

//   return (
//     <div className="app-frame">
//       <aside className={isSidebarOpen ? "app-sidebar app-sidebar--open" : "app-sidebar"}>
//         <div className="app-brand">
//           <span>WhatsApp CRM</span>
//           <small>{organization?.name || "Loading organization"}</small>
//         </div>
//         <nav className="app-nav" aria-label="Primary navigation">
//           {visiblePrimaryLinks.map(renderNavLink)}
//         </nav>
//       </aside>

//       {isSidebarOpen ? <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setIsSidebarOpen(false)} type="button" /> : null}

//       <div className="app-main">
//         <header className="topbar">
//           <button
//             className="icon-button menu-button"
//             onClick={() => setIsSidebarOpen((current) => !current)}
//             type="button"
//           >
//             Menu
//           </button>
//           <div>
//             <strong>{organization?.name || "CRM"}</strong>
//             <span>{role}</span>
//           </div>
//           <div className="topbar-actions">
//             <button className="button button--small" onClick={() => setIsNotificationOpen((current) => !current)} type="button">
//               Notifications ({notifications.length})
//             </button>
//           </div>
//         </header>

//         {isNotificationOpen ? (
//           <section className="notification-center">
//             <div className="notification-center__header">
//               <h2>Notifications</h2>
//               <button className="button button--small" onClick={clearNotifications} type="button">
//                 Clear
//               </button>
//             </div>
//             {notifications.length === 0 ? <p className="empty-copy">No local notifications yet.</p> : null}
//             <div className="notification-list">
//               {notifications.map((notification) => (
//                 <article className={`notification-item notification-item--${notification.type}`} key={notification.id}>
//                   <strong>{notification.title}</strong>
//                   {notification.message ? <p>{notification.message}</p> : null}
//                   <span>{new Date(notification.createdAt).toLocaleTimeString()}</span>
//                 </article>
//               ))}
//             </div>
//           </section>
//         ) : null}

//         <Outlet context={{ role, organization }} />
//       </div>
//       <ToastStack />
//     </div>
//   );
// }

// export default AppFrame;

import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";

import { getCurrentOrganization } from "../services/organizationService.js";
import { clearTokens } from "../services/tokenStorage.js";
import { useNotifications } from "./NotificationProvider.jsx";
import ToastStack from "./ToastStack.jsx";

const primaryLinks = [
  { label: "Dashboard", to: "/dashboard", roles: ["owner", "admin", "agent"], icon: "grid" },
  { label: "Inbox", to: "/inbox", roles: ["owner", "admin", "agent"], icon: "chat" },
  { label: "Contacts", to: "/contacts", roles: ["owner", "admin", "agent"], icon: "users" },
  { label: "Pipelines", to: "/pipelines", roles: ["owner", "admin", "agent"], icon: "pipeline" },
  { label: "Broadcasts", to: "/broadcasts", roles: ["owner", "admin"], icon: "broadcast" },
  { label: "Automations", to: "/automations", roles: ["owner", "admin"], icon: "bolt" },
  { label: "Flows", to: "/flows", roles: ["owner", "admin"], icon: "flow", badge: "BETA" },
  { label: "Settings", to: "/settings?tab=whatsapp", roles: ["owner", "admin"], icon: "settings" },
];

function AppFrame() {
  const navigate = useNavigate();
  const location = useLocation();
  const { notifications, clearNotifications } = useNotifications();

  const [organization, setOrganization] = useState(null);
  const [role, setRole] = useState("agent");

  // Controls desktop sidebar collapse and mobile sidebar drawer.
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    getCurrentOrganization()
      .then((data) => {
        if (!isMounted) return;
        setOrganization(data);
        setRole(data.current_user_role || "agent");
      })
      .catch((error) => {
        if (error.response?.status === 401) {
          clearTokens();
          navigate("/login", { replace: true });
        }
      });

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  // On mobile, close the sidebar drawer after route navigation.
  useEffect(() => {
    if (window.innerWidth <= 820) {
      setIsSidebarOpen(false);
    }
  }, [location.pathname]);

  const visiblePrimaryLinks = useMemo(
    () => primaryLinks.filter(({ roles }) => roles.includes(role)),
    [role],
  );

  function renderIcon(icon) {
    const icons = {
      grid: "D",
      chat: "I",
      users: "C",
      pipeline: "P",
      broadcast: "B",
      bolt: "A",
      flow: "F",
      settings: "S",
    };

    return (
      <span className="app-nav__icon" aria-hidden="true">
        {icons[icon] || "-"}
      </span>
    );
  }

  function renderNavLink({ label, to, icon, badge }) {
    return (
      <NavLink
        onClick={() => {
          if (window.innerWidth <= 820) {
            setIsSidebarOpen(false);
          }
        }}
        className={({ isActive }) =>
          isActive || (label === "Settings" && location.pathname.startsWith("/settings"))
            ? "app-nav__link app-nav__link--active"
            : "app-nav__link"
        }
        key={to}
        to={to}
      >
        <span>
          {renderIcon(icon)}
          {label}
        </span>
        {badge ? <small className="nav-badge">{badge}</small> : null}
      </NavLink>
    );
  }

  return (
    <div
      className={
        isSidebarOpen
          ? "app-frame app-frame--sidebar-open"
          : "app-frame app-frame--sidebar-closed"
      }
    >
      <aside className={isSidebarOpen ? "app-sidebar app-sidebar--open" : "app-sidebar"}>
        <div className="app-brand">
          <span>WhatsApp CRM</span>
          <small>{organization?.name || "Loading organization"}</small>
        </div>

        <nav className="app-nav" aria-label="Primary navigation">
          {visiblePrimaryLinks.map(renderNavLink)}
        </nav>
      </aside>

      {isSidebarOpen ? (
        <button
          className="sidebar-scrim"
          aria-label="Close menu"
          onClick={() => setIsSidebarOpen(false)}
          type="button"
        />
      ) : null}

      <div className="app-main">
        <header className="topbar">
          <button
            className="icon-button menu-button"
            onClick={() => setIsSidebarOpen((current) => !current)}
            type="button"
          >
            Menu
          </button>

          <div>
            <strong>{organization?.name || "CRM"}</strong>
            <span>{role}</span>
          </div>

          <div className="topbar-actions">
            <button
              className="button button--small"
              onClick={() => setIsNotificationOpen((current) => !current)}
              type="button"
            >
              Notifications ({notifications.length})
            </button>
          </div>
        </header>

        {isNotificationOpen ? (
          <section className="notification-center">
            <div className="notification-center__header">
              <h2>Notifications</h2>
              <button className="button button--small" onClick={clearNotifications} type="button">
                Clear
              </button>
            </div>

            {notifications.length === 0 ? (
              <p className="empty-copy">No local notifications yet.</p>
            ) : null}

            <div className="notification-list">
              {notifications.map((notification) => (
                <article
                  className={`notification-item notification-item--${notification.type}`}
                  key={notification.id}
                >
                  <strong>{notification.title}</strong>
                  {notification.message ? <p>{notification.message}</p> : null}
                  <span>{new Date(notification.createdAt).toLocaleTimeString()}</span>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <Outlet context={{ role, organization }} />
      </div>

      <ToastStack />
    </div>
  );
}

export default AppFrame;