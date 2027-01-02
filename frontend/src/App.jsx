import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { useEffect, useState, createContext, useContext, lazy, Suspense } from "react";
import axios from "axios";
import BASE_URL from "./config/api";
import { Toaster } from "react-hot-toast";

import DashboardLayout from "./components/DashboardLayout";
import LoadingOverlay from "./components/LoadingOverlay";

/* INTERNAL AUTH (eager for immediate login render) */
import InternalLogin from "./pages/InternalLogin";

/* PROTECTED ROUTE */
import BaseProtectedRoute from "./components/ProtectedRoute";
import { getAllModules } from "./config/menuItems";
import { jwtDecode } from "jwt-decode";

/* LAZY-LOADED DASHBOARDS & TOOLS (Code-split for maximum performance) */
const QRScannerPage = lazy(() => import("./pages/Qrscannerpage"));
const PODetailsPage = lazy(() => import("./pages/PODetailsPage"));
const OCRScanEntry = lazy(() => import("./pages/OCRScanEntry"));
const BillingCountReport = lazy(() => import("./pages/BillingCountReport"));
const InternalRegister = lazy(() => import("./pages/InternalRegister"));
const ManualBoxPage = lazy(() => import("./pages/ManualBoxPage"));
const CertificateNumbering = lazy(() => import("./pages/Certificatenumbering"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const ArchivedRecords = lazy(() => import("./pages/ArchivedRecords"));
const PlannerDashboard = lazy(() => import("./pages/PlannerDashboard"));
const CustomerDashboard = lazy(() => import("./pages/CustomerDashboard"));
const Production = lazy(() => import("./pages/Production"));
const WastageReport = lazy(() => import("./pages/Waste"));
const SummaryReport = lazy(() => import("./pages/SummaryReport"));
const ProductionMachineStatusModule = lazy(() => import("./pages/ProductionMachineStatusModule"));
const ProductionRealDashboard = lazy(() => import("./pages/ProductionTrack"));
const LiveProductionPortal = lazy(() => import("./pages/Liveproductionportal"));
const DispatchManagement = lazy(() => import("./pages/DispatchManagement"));
const Productionreportt = lazy(() => import("./pages/Productionreportt"));
const ProductionReport = lazy(() => import("./pages/ProductionReport"));
const PrintingIns = lazy(() => import("./pages/PrintingIns"));
const Scheduler = lazy(() => import("./pages/Scheduler"));
const PersoReport = lazy(() => import("./pages/Persoreport"));
const ShreddingDashboard = lazy(() => import("./pages/ShreddingDashboard"));
const AllowanceJustification = lazy(() => import("./pages/AllowanceJustification"));
const InwardRegister = lazy(() => import("./pages/Inwardregister"));
const NewIndent = lazy(() => import("./pages/Newindent"));
const ArtworkRepository = lazy(() => import("./pages/ArtworkRepository"));
const PreprocessDashboard = lazy(() => import("./pages/Preprocessdashboard"));
const PlateRequestform = lazy(() => import("./pages/Platerequestform"));
const WelcomeBoardGenerator = lazy(() => import("./pages/Welcomeboardgenerator"));
const KasArtworkDashboard = lazy(() => import("./pages/Kasartworkdashboard"));
const InventoryDashboard = lazy(() => import("./pages/Inventorydashboard"));
const CalibrationDashboard = lazy(() => import("./pages/Calibrationdashboard"));
const ReceivingInspectionDashboard = lazy(() => import("./pages/ReceivingInspectionDashboard"));
const NewInspectionForm = lazy(() => import("./pages/NewInspectionForm"));
const ClickReport = lazy(() => import("./pages/Clickreport"));
const CustomerSatisfaction = lazy(() => import("./pages/CustomerSatisfaction"));
const CustomerOnboarding = lazy(() => import("./pages/Customeronboarding"));
const JobValidation = lazy(() => import("./pages/Jobvalidation"));
const RawMaterialIndent = lazy(()=> import("./pages/Rawmaterialindent"));
const FormResponses = lazy(() => import("./pages/FormResponses"));
const CardTracker = lazy(() => import("./pages/CardTracker"));
const SapUpload = lazy(() => import("./pages/SapUpload"));
const SapReports = lazy(() => import("./pages/SapReports"));
const PrepressArtworkDashboard = lazy(() => import("./pages/Prepressartworkdashboard"));
const SapTeam = lazy(() => import("./pages/SapTeam"));
const MachineUtilization = lazy(() => import("./pages/MachineUtilization"));

/* SESSION HANDLING: refreshed tokens, background polling, forced logout */
const BACKGROUND_URLS = ["/api/auth/announcement", "/api/messenger/unread"];

const tokenId = (t) => {
  try {
    return t ? jwtDecode(t).sid || t : null;
  } catch {
    return t || null;
  }
};

const clearSession = () => {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    sessionStorage.clear();
  } catch {}
  window.location.href = import.meta.env.BASE_URL || "/";
};

axios.interceptors.request.use((config) => {
  if (BACKGROUND_URLS.some((u) => String(config.url || "").includes(u))) {
    config.headers = config.headers || {};
    config.headers["X-Background"] = "1";
  }
  return config;
});

axios.interceptors.response.use(
  (res) => {
    const fresh = res.headers?.["x-refreshed-token"];
    if (fresh) {
      try {
        localStorage.setItem("token", fresh);
      } catch {}
    }
    return res;
  },
  (err) => {
    const url = String(err.config?.url || "");
    if (err.response?.status === 401 && localStorage.getItem("token") && !url.includes("/internal/login")) {
      clearSession();
    }
    return Promise.reject(err);
  }
);

const RolesCtx = createContext({ extra: [], ready: true });
// Master roles are added to every route except ADMIN-only ones (those have a single allowed role)
const ProtectedRoute = ({ allowedRoles = [], ...props }) => {
  const { extra, ready } = useContext(RolesCtx);
  const location = useLocation();
  // wait until the roles for the current token are loaded, otherwise a custom role is rejected right after login
  if (!ready) return <LoadingOverlay />;

  // per-user module restriction (blocks typing the URL manually)
  let userRole = "";
  let userModules = [];
  try {
    const decoded = jwtDecode(localStorage.getItem("token") || "");
    userRole = String(decoded.role || "").toLowerCase();
    userModules = decoded.modules || [];
  } catch {}
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const isMenuPath = getAllModules().some((m) => m.to === path);
  if (
    userRole !== "admin" &&
    Array.isArray(userModules) &&
    userModules.length > 0 &&
    isMenuPath &&
    !userModules.includes(path)
  ) {
    return <Navigate to={userModules[0]} replace />;
  }

  return <BaseProtectedRoute {...props} allowedRoles={allowedRoles.length > 1 ? [...allowedRoles, ...extra] : allowedRoles} />;
};

function App() {
  const location = useLocation();
  const [initialLoading, setInitialLoading] = useState(
    () => typeof document !== "undefined" && !document.getElementById("pre-loader-overlay")
  );

  useEffect(() => {
    const pre = document.getElementById("pre-loader-overlay");
    let removeTimer;
    const timer = setTimeout(() => {
      setInitialLoading(false);
      if (pre) {
        pre.style.transition = "opacity 0.25s ease";
        pre.style.opacity = "0";
        pre.style.pointerEvents = "none";
        removeTimer = setTimeout(() => pre.remove(), 260);
      }
    }, 2000);
    return () => {
      clearTimeout(timer);
      clearTimeout(removeTimer);
    };
  }, []);



  const [extraRoles, setExtraRoles] = useState(() => {
    try {
      const cached = sessionStorage.getItem("extraRoles");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [rolesToken, setRolesToken] = useState(() => {
    try {
      return sessionStorage.getItem("extraRolesToken") || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setExtraRoles([]);
      setRolesToken(null);
      try {
        sessionStorage.removeItem("extraRoles");
        sessionStorage.removeItem("extraRolesToken");
      } catch {}
      return;
    }
    if (tokenId(token) === rolesToken && extraRoles.length > 0) return;

    axios
      .get(`${BASE_URL}/api/master/roles`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => {
        const roles = (r.data || []).map((x) => String(x.name).toUpperCase());
        setExtraRoles(roles);
        setRolesToken(tokenId(token));
        try {
          sessionStorage.setItem("extraRoles", JSON.stringify(roles));
          sessionStorage.setItem("extraRolesToken", tokenId(token));
        } catch {}
      })
      .catch(() => {})
      .finally(() => setRolesToken(tokenId(token)));
  }, [location.pathname, rolesToken]);

  return (
    <>
      {initialLoading && <LoadingOverlay />}
      <Toaster position="top-right" />

      <RolesCtx.Provider
        value={{
          extra: extraRoles,
          ready: !localStorage.getItem("token") || rolesToken === tokenId(localStorage.getItem("token")),
        }}
      >
        <Suspense fallback={<LoadingOverlay />}>
          <Routes>
            {/* 🔐 LOGIN ROUTES */}
            <Route path="/" element={<InternalLogin />} />

            {/* 🧭 DASHBOARD LAYOUT ROUTES */}
            <Route element={<DashboardLayout />}>
              {/* ADMIN */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/archived-records"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <ArchivedRecords />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/form-responses"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","PRODUCTION","SUPERVISOR","PLANNER","DISPATCH","SCANNER","KAS","PREPRESS","ORDER MANAGEMENT"]}>
                    <FormResponses />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/perso"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","PRODUCTION","SUPERVISOR","PLANNER","DISPATCH","SCANNER","KAS","PREPRESS","ORDER MANAGEMENT"]}>
                    <ProductionMachineStatusModule />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/internal-register"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <InternalRegister />
                  </ProtectedRoute>
                }
              />
              <Route path="/raw-material-indent" element={
                <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                  <RawMaterialIndent />
                </ProtectedRoute>
              }/>

              <Route
  path="/job-validation"
  element={
    <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
      <JobValidation />
    </ProtectedRoute>
  }
/>
              <Route
                path="/plate-request"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","PRODUCTION","SUPERVISOR","PLANNER","DISPATCH","SCANNER","KAS","PREPRESS","ORDER MANAGEMENT"]}>
                    <PlateRequestform />
                  </ProtectedRoute>
                }
              />
              {/* STOCK / CARD TRACKER */}
              <Route
                path="/card-tracker"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <CardTracker />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sap-upload"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <SapUpload />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sap-reports"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <SapReports />
                  </ProtectedRoute>
                }
              />

              {/* PLANNER */}
              <Route
                path="/planner"
                element={
                  <ProtectedRoute allowedRoles={["PLANNER", "ADMIN","ORDER MANAGEMENT","SCANNER","KAS","PREPRESS","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <PlannerDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/certificate-numbering"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <CertificateNumbering />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/welcome-board"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <WelcomeBoardGenerator />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/ocr-scan"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <OCRScanEntry />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/new-in"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <NewIndent />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/artwork-repository"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <ArtworkRepository />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/scan"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <QRScannerPage/>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/po-details"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <PODetailsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/manual-box"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <ManualBoxPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/production-real"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <ProductionRealDashboard/>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/production-portal"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <LiveProductionPortal/>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/dispatch"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <DispatchManagement/>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/click-report"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <ClickReport />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/preprocess"
                element={
                  <ProtectedRoute allowedRoles={["PREPRESS", "ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","SCANNER","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <PreprocessDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/billing-report"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN", "KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <BillingCountReport />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/prepress-artwork"
                element={
                  <ProtectedRoute allowedRoles={["PREPRESS", "ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","SCANNER","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <PrepressArtworkDashboard />
                  </ProtectedRoute>
                }
              />

              {/* ORDER MANAGEMENTS */}
              <Route
                path="/customer-dashboard"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />

              {/* PRODUCTION */}
              <Route
                path="/production"
                element={
                  <ProtectedRoute allowedRoles={["PRODUCTION", "ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","DISPATCH","SUPERVISOR"]}>
                    <Production />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/scheduler"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <Scheduler />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/print"
                element={
                  <ProtectedRoute allowedRoles={["KAS", "ADMIN","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <PrintingIns/>
                  </ProtectedRoute>
                }
              />

              {/* WASTE */}
              <Route
                path="/waste"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <WastageReport />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/receiving-inspection"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <ReceivingInspectionDashboard/>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/new-inspection"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <NewInspectionForm/>
                  </ProtectedRoute>
                }
              />

              {/* REPORTS */}
              <Route
                path="/summary"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <SummaryReport />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/calibration"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER","ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <CalibrationDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/kas"
                element={
                  <ProtectedRoute allowedRoles={["KAS", "ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <KasArtworkDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/production-report"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <ProductionReport />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/perso-machine-report"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <PersoReport />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/perso-report"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <Productionreportt />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/inventory-dashboard"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <InventoryDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/allowance-justification"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <AllowanceJustification />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/shredding"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <ShreddingDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/csat"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <CustomerSatisfaction />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer-onboarding"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <CustomerOnboarding />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inward-register"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <InwardRegister />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/machine-utilization"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <MachineUtilization />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sap-team"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN","KAS","PLANNER", "ORDER MANAGEMENT","PRODUCTION","DISPATCH","SUPERVISOR"]}>
                    <SapTeam />
                  </ProtectedRoute>
                }
              />
            </Route>
          </Routes>
        </Suspense>
      </RolesCtx.Provider>
    </>
  );
}

export default App;
