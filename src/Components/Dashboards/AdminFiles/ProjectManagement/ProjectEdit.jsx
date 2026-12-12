import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { db } from "../../../Auth/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  Shield,
  Building2,
  MapPin,
  Zap,
  Cog,
  Calendar,
  Briefcase,
  Package,
  FileText,
  UserCheck,
  ArrowLeft,
  Save,
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../../utils/toast";
import { useAuth } from "../../../Auth/AuthContext";
import { resetVerificationReviewState } from "../../../../utils/externalReviewCycle";

const externalReviewerFields = [
  { idKey: "externalReviewerId", nameKey: "externalReviewerName", label: "External Lead Reviewer", required: true },
  { idKey: "externalReviewerId2", nameKey: "externalReviewerName2", label: "External Reviewer 1" },
  { idKey: "externalReviewerId3", nameKey: "externalReviewerName3", label: "External Reviewer 2" },
  { idKey: "externalReviewerId4", nameKey: "externalReviewerName4", label: "External Reviewer 3" },
  { idKey: "externalReviewerId5", nameKey: "externalReviewerName5", label: "External Reviewer 4" },
  { idKey: "externalReviewerId6", nameKey: "externalReviewerName6", label: "External Reviewer 5" },
  { idKey: "externalReviewerId7", nameKey: "externalReviewerName7", label: "External Reviewer 6" },
  { idKey: "externalReviewerId8", nameKey: "externalReviewerName8", label: "External Reviewer 7" },
];

const ProjectEdit = () => {
  const { user } = useAuth();
  const { id, projectId } = useParams();
  const routeProjectId = projectId || id || "";
  const navigate = useNavigate();
  const location = useLocation();

  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [projectDocId, setProjectDocId] = useState("");

  const [clients, setClients] = useState([]);
  const [locations, setLocations] = useState([]);
  const [inspectionTypes, setInspectionTypes] = useState([]);
  const [masterEquipment, setMasterEquipment] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [externalReviewers, setExternalReviewers] = useState([]);
  const [managers, setManagers] = useState([]);

  const [setupData, setSetupData] = useState({
    projectId: "",
    projectName: "",
    clientId: "",
    clientName: "",
    clientLogo: "",
    locationId: "",
    locationName: "",
    locationLogo: "",
    inspectionTypeId: "",
    inspectionTypeCode: "",
    inspectionTypeName: "",
    selectedTechnique: "",
    reportTemplate: "",
    equipmentId: "",
    equipmentTag: "",
    equipmentCategory: "",
    reportNum: "",
    contractNumber: "",
    pidNumber: "",
    inspectorId: "",
    inspectorName: "",
    supervisorId: "",
    supervisorName: "",
    externalReviewerId: "",
    externalReviewerName: "",
    externalReviewerId2: "",
    externalReviewerName2: "",
    externalReviewerId3: "",
    externalReviewerName3: "",
    externalReviewerId4: "",
    externalReviewerName4: "",
    externalReviewerId5: "",
    externalReviewerName5: "",
    externalReviewerId6: "",
    externalReviewerName6: "",
    externalReviewerId7: "",
    externalReviewerName7: "",
    externalReviewerId8: "",
    externalReviewerName8: "",
    managerId: "",
    managerName: "",
    startDate: "",
    status: "Not started- Report With Inspector",
  });

  useEffect(() => {
    const unsubClients = onSnapshot(
      query(collection(db, "clients"), orderBy("name", "asc")),
      (snap) => setClients(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const unsubLocs = onSnapshot(
      query(collection(db, "locations"), orderBy("name", "asc")),
      (snap) => setLocations(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const unsubTypes = onSnapshot(
      query(collection(db, "inspection_types"), orderBy("title", "asc")),
      (snap) =>
        setInspectionTypes(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const unsubEquip = onSnapshot(
      query(collection(db, "equipment"), orderBy("tagNumber", "asc")),
      (snap) =>
        setMasterEquipment(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const unsubInspectors = onSnapshot(
      query(collection(db, "users"), where("role", "==", "Inspector")),
      (snap) =>
        setInspectors(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const unsubSupervisors = onSnapshot(
      query(collection(db, "users"), where("role", "==", "Lead Inspector")),
      (snap) =>
        setSupervisors(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const unsubExternalReviewers = onSnapshot(
      query(collection(db, "users"), where("role", "==", "External_Reviewer")),
      (snap) =>
        setExternalReviewers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
    const unsubManagers = onSnapshot(
      query(collection(db, "users"), where("role", "==", "Manager")),
      (snap) => setManagers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );

    return () => {
      unsubClients();
      unsubLocs();
      unsubTypes();
      unsubEquip();
      unsubInspectors();
      unsubSupervisors();
      unsubExternalReviewers();
      unsubManagers();
    };
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      if (location.state?.project) {
        setSetupData((prev) => ({ ...prev, ...location.state.project }));
        setProjectDocId(location.state.project.id || "");
        setLoading(false);
        return;
      }

      if (!routeProjectId) {
        setLoading(false);
        return;
      }

      try {
        let resolvedDoc = null;
        const projectQuery = query(
          collection(db, "projects"),
          where("projectId", "==", routeProjectId),
          limit(1),
        );
        const snapshot = await getDocs(projectQuery);
        if (!snapshot.empty) {
          resolvedDoc = snapshot.docs[0];
        }

        if (!resolvedDoc) {
          const docSnap = await getDoc(doc(db, "projects", routeProjectId));
          if (docSnap.exists()) {
            resolvedDoc = docSnap;
          }
        }

        if (!resolvedDoc) {
          toast.error("Project not found.");
          navigate("/admin/projects");
          return;
        }

        setProjectDocId(resolvedDoc.id);
        setSetupData((prev) => ({ ...prev, ...resolvedDoc.data() }));
      } catch (error) {
        toast.error(getToastErrorMessage(error, "Unable to load the project."));
      } finally {
        setLoading(false);
      }
    };

    bootstrap();
  }, [location.state, routeProjectId, navigate]);

  const availableLocations = useMemo(
    () => locations.filter((loc) => loc.clientId === setupData.clientId),
    [locations, setupData.clientId],
  );

  useEffect(() => {
    if (!setupData.locationId || setupData.locationLogo) return;
    const matchedLocation = locations.find(
      (loc) => loc.id === setupData.locationId,
    );
    if (matchedLocation?.logo) {
      setSetupData((prev) =>
        prev.locationLogo
          ? prev
          : { ...prev, locationLogo: matchedLocation.logo },
      );
    }
  }, [locations, setupData.locationId, setupData.locationLogo]);
  const selectedProtocol = useMemo(
    () => inspectionTypes.find((t) => t.id === setupData.inspectionTypeId),
    [inspectionTypes, setupData.inspectionTypeId],
  );
  const authorizedTechniques = selectedProtocol?.requiredTechniques || [];
  const isTechniqueRequired = authorizedTechniques.length > 0;
  const inspectorStatusName = setupData.inspectorName || "Inspector";
  const supervisorStatusName = setupData.supervisorName || "Lead Inspector";
  const managerStatusName = setupData.managerName || "Manager";
  const statusOptions = useMemo(
    () => [
      `Not started- Report With ${inspectorStatusName}`,
      "Planned",
      `In Progress - Report With ${inspectorStatusName}`,
      `Pending Confirmation- Report With ${supervisorStatusName}`,
      `Passed and Forwarded to ${managerStatusName}`,
      "On-Hold",
      "Completed",
      "Approved",
    ],
    [inspectorStatusName, supervisorStatusName, managerStatusName],
  );
  const resolvedStatusOptions = statusOptions.includes(setupData.status)
    ? statusOptions
    : [...statusOptions, setupData.status].filter(Boolean);
  const availableExternalReviewers = useMemo(
    () =>
      externalReviewers.filter(
        (reviewer) =>
          setupData.clientId &&
          String(reviewer.clientId || "").trim() === String(setupData.clientId).trim(),
      ),
    [externalReviewers, setupData.clientId],
  );
  const getAvailableExternalReviewersForField = (fieldIdKey) =>
    availableExternalReviewers.filter((reviewer) => {
      const reviewerId = String(reviewer.id || "").trim();
      return (
        !reviewerId ||
        setupData[fieldIdKey] === reviewerId ||
        !externalReviewerFields.some(
          (otherField) =>
            otherField.idKey !== fieldIdKey &&
            String(setupData[otherField.idKey] || "").trim() === reviewerId,
        )
      );
    });
  const clearedExternalReviewerAssignments = externalReviewerFields.reduce(
    (acc, field) => ({
      ...acc,
      [field.idKey]: "",
      [field.nameKey]: "",
    }),
    {},
  );

  const handleUpdate = async (e) => {
    e.preventDefault();
    setIsUpdating(true);
    try {
      let resolvedDocId = projectDocId;
      if (!resolvedDocId && setupData.projectId) {
        const projectQuery = query(
          collection(db, "projects"),
          where("projectId", "==", setupData.projectId),
          limit(1),
        );
        const snapshot = await getDocs(projectQuery);
        if (!snapshot.empty) {
          resolvedDocId = snapshot.docs[0].id;
        }
      }
      if (!resolvedDocId) {
        throw new Error("Project reference missing.");
      }

      await updateDoc(doc(db, "projects", resolvedDocId), {
        ...setupData,
        approvedAt:
          setupData.status === "Approved"
            ? setupData.approvedAt || serverTimestamp()
            : setupData.approvedAt || null,
        inspectionEndDate:
          setupData.status === "Approved"
            ? setupData.inspectionEndDate || serverTimestamp()
            : setupData.inspectionEndDate || null,
        clientReviewDecisionAt: setupData.status === "Approved" ? null : setupData.clientReviewDecisionAt || null,
        clientReviewDecisionBy: setupData.status === "Approved" ? null : setupData.clientReviewDecisionBy || null,
        clientReviewDecisionById:
          setupData.status === "Approved" ? null : setupData.clientReviewDecisionById || null,
        reportAcceptedAt: setupData.status === "Approved" ? null : setupData.reportAcceptedAt || null,
        reportAcceptedBy: setupData.status === "Approved" ? null : setupData.reportAcceptedBy || null,
        reportRejectedAt: setupData.status === "Approved" ? null : setupData.reportRejectedAt || null,
        reportRejectedBy: setupData.status === "Approved" ? null : setupData.reportRejectedBy || null,
        externalFeedbackLatestMessage:
          setupData.status === "Approved" ? null : setupData.externalFeedbackLatestMessage || null,
        externalFeedbackLatestDecisionAt:
          setupData.status === "Approved" ? null : setupData.externalFeedbackLatestDecisionAt || null,
        externalFeedbackLatestBy:
          setupData.status === "Approved" ? null : setupData.externalFeedbackLatestBy || null,
        externalFeedbackLatestByEmail:
          setupData.status === "Approved" ? null : setupData.externalFeedbackLatestByEmail || null,
        externalFeedbackLatestId:
          setupData.status === "Approved" ? null : setupData.externalFeedbackLatestId || null,
        externalFeedbackLatestStatus:
          setupData.status === "Approved" ? null : setupData.externalFeedbackLatestStatus || null,
        returnNote: setupData.status === "Approved" ? "" : setupData.returnNote || "",
        lastUpdated: serverTimestamp(),
        adminId: user?.uid || "",
        adminName: user?.displayName || user?.name || "System Admin",
      });

      if (setupData.status === "Approved") {
        await resetVerificationReviewState({
          db,
          projectDocId: resolvedDocId,
          projectId: setupData.projectId || "",
        });
      }
      toast.success("Project updated successfully.");
      navigate("/admin/projects");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to update the project."));
    } finally {
      setIsUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-slate-950 text-orange-500">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-orange-500" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      <AdminNavbar />
      <div className="flex flex-1">
        <AdminSidebar />
        <main className="flex-1 ml-16 lg:ml-64 p-4 sm:p-6 lg:p-8 bg-slate-950">
          <div className="max-w-6xl mx-auto">
            <header className="mb-8 border-b border-slate-900 pb-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <button
                    type="button"
                    onClick={() => navigate("/admin/projects")}
                    className="flex items-center gap-2 text-slate-500 hover:text-orange-500 transition-colors text-xs font-semibold uppercase tracking-wider mb-3"
                  >
                    <ArrowLeft size={14} /> Back to Directory
                  </button>
                  <h1 className="text-2xl sm:text-3xl font-bold uppercase tracking-tight flex items-center gap-3 text-white">
                    <Shield className="text-orange-500" /> Project Update
                  </h1>
                </div>
                <div className="flex items-center gap-3">
                  <span className="px-3.5 py-1.5 rounded-xl border border-slate-800 bg-slate-900/80 text-xs font-mono uppercase tracking-wider text-slate-400">
                    ID: <strong className="text-white">{setupData.projectId || "N/A"}</strong>
                  </span>
                </div>
              </div>

              {/* Quick Jump Section Navigation */}
              <div className="flex items-center gap-2 overflow-x-auto pt-6 scrollbar-none">
                <a
                  href="#edit-section-client"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  1. Client & Facility
                </a>
                <a
                  href="#edit-section-protocol"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  2. Protocol & Technique
                </a>
                <a
                  href="#edit-section-asset"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  3. Asset
                </a>
                <a
                  href="#edit-section-team"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  4. Team
                </a>
                <a
                  href="#edit-section-docs"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  5. Docs
                </a>
                <a
                  href="#edit-section-schedule"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  6. Schedule & Status
                </a>
              </div>
            </header>

            <form
              onSubmit={handleUpdate}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              <div className="lg:col-span-2 space-y-6">
                <div id="edit-section-client" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <Building2 size={14} /> 1. Client & Facility Assignment
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Select Client
                      </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.clientId}
                        onChange={(e) => {
                          const selected = clients.find(
                            (c) => c.id === e.target.value,
                          );
                          setSetupData((prev) => ({
                            ...prev,
                            clientId: selected?.id || "",
                            clientName: selected?.name || "",
                            clientLogo: selected?.logo || "",
                            locationId: "",
                            locationName: "",
                            locationLogo: "",
                            ...clearedExternalReviewerAssignments,
                          }));
                        }}
                      >
                        <option value="">Select client</option>
                        {clients.map((client) => (
                          <option key={client.id} value={client.id}>
                            {client.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Select Location
                      </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.locationId}
                        onChange={(e) => {
                          const selected = availableLocations.find(
                            (l) => l.id === e.target.value,
                          );
                          setSetupData((prev) => ({
                            ...prev,
                            locationId: selected?.id || "",
                            locationName: selected?.name || "",
                            locationLogo: selected?.logo || "",
                          }));
                        }}
                      >
                        <option value="">Select location</option>
                        {availableLocations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div id="edit-section-protocol" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <Zap size={14} /> 2. Inspection Protocol & Technique
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Inspection Type
                      </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.inspectionTypeId}
                        onChange={(e) => {
                          const selected = inspectionTypes.find(
                            (t) => t.id === e.target.value,
                          );
                          setSetupData((prev) => ({
                            ...prev,
                            inspectionTypeId: selected?.id || "",
                            inspectionTypeCode: selected?.title || "",
                            inspectionTypeName: selected?.fullName || "",
                            selectedTechnique: "",
                            reportTemplate: "",
                          }));
                        }}
                      >
                        <option value="">Select inspection type</option>
                        {inspectionTypes.map((type) => (
                          <option key={type.id} value={type.id}>
                            {type.title} - {type.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Technique
                      </label>
                      <select
                        required={isTechniqueRequired}
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.selectedTechnique}
                        onChange={(e) =>
                          setSetupData((prev) => ({
                            ...prev,
                            selectedTechnique: e.target.value,
                            reportTemplate: e.target.value,
                          }))
                        }
                      >
                        <option value="">Select technique</option>
                        {(authorizedTechniques.length
                          ? authorizedTechniques
                          : ["Visual", "Ultrasonic Test", "Detailed", "Integrity Check", "AUT", "MUT"]
                        ).map((tech) => (
                          <option key={tech} value={tech}>
                            {tech}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div id="edit-section-asset" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <Package size={14} /> 3. Asset Identification
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Select Equipment
                      </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.equipmentId}
                        onChange={(e) => {
                          const selected = masterEquipment.find(
                            (eq) => eq.id === e.target.value,
                          );
                          setSetupData((prev) => ({
                            ...prev,
                            equipmentId: selected?.id || "",
                            equipmentTag: selected?.tagNumber || "",
                            equipmentCategory: selected?.category || "",
                          }));
                        }}
                      >
                        <option value="">Select equipment</option>
                        {masterEquipment.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.tagNumber} - {eq.category}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Equipment Tag
                      </label>
                      <input
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.equipmentTag}
                        readOnly
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <div id="edit-section-team" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <UserCheck size={14} /> 4. Team Assignment
                  </h2>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Assign Inspector
                      </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.inspectorId}
                        onChange={(e) => {
                          const selected = inspectors.find(
                            (ins) => ins.id === e.target.value,
                          );
                          const assignedInspectorName =
                            selected?.displayName || selected?.name || "";
                          setSetupData((prev) => ({
                            ...prev,
                            inspectorId: selected?.id || "",
                            inspectorName: assignedInspectorName,
                            status:
                              !prev.status ||
                              String(prev.status).toLowerCase().startsWith("not started")
                                ? `Not started- Report With ${assignedInspectorName || "Inspector"}`
                                : prev.status,
                          }));
                        }}
                      >
                        <option value="">Select inspector</option>
                        {inspectors.map((ins) => (
                          <option key={ins.id} value={ins.id}>
                            {ins.displayName || ins.name || ins.email}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Assign Reviewer
                      </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.supervisorId}
                        onChange={(e) => {
                          const selected = supervisors.find(
                            (sup) => sup.id === e.target.value,
                          );
                          setSetupData((prev) => ({
                            ...prev,
                            supervisorId: selected?.id || "",
                            supervisorName:
                              selected?.displayName || selected?.name || "",
                          }));
                        }}
                      >
                        <option value="">Select lead inspector</option>
                        {supervisors.map((sup) => (
                          <option key={sup.id} value={sup.id}>
                            {sup.displayName || sup.name || sup.email}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                      {externalReviewerFields.map((field) => (
                        <div key={field.idKey} className="space-y-2">
                          <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                            {field.label}
                          </label>
                          <select
                            required={field.required}
                            disabled={!setupData.clientId}
                            className={`w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white ${
                              !setupData.clientId ? "opacity-40 cursor-not-allowed" : ""
                            }`}
                            value={setupData[field.idKey] || ""}
                            onChange={(e) => {
                              const selectedReviewerId = e.target.value;
                              if (
                                selectedReviewerId &&
                                externalReviewerFields.some(
                                  (otherField) =>
                                    otherField.idKey !== field.idKey &&
                                    setupData[otherField.idKey] === selectedReviewerId,
                                )
                              ) {
                                toast.warn("This external reviewer has already been selected.");
                                return;
                              }
                              const selected = getAvailableExternalReviewersForField(
                                field.idKey,
                              ).find((reviewer) => reviewer.id === selectedReviewerId);
                              setSetupData((prev) => ({
                                ...prev,
                                [field.idKey]: selectedReviewerId,
                                [field.nameKey]:
                                  selected?.displayName ||
                                  selected?.name ||
                                  selected?.fullName ||
                                  (selectedReviewerId ? "External Reviewer" : ""),
                              }));
                            }}
                          >
                            <option value="">
                              {setupData.clientId
                                ? "Select external reviewer"
                                : "Select client first"}
                            </option>
                            {getAvailableExternalReviewersForField(field.idKey).map((reviewer) => (
                              <option key={reviewer.id} value={reviewer.id}>
                                {reviewer.displayName ||
                                  reviewer.name ||
                                  reviewer.fullName ||
                                  reviewer.email}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Assign Manager
                      </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.managerId}
                        onChange={(e) => {
                          const selected = managers.find(
                            (mgr) => mgr.id === e.target.value,
                          );
                          setSetupData((prev) => ({
                            ...prev,
                            managerId: selected?.id || "",
                            managerName:
                              selected?.displayName ||
                              selected?.name ||
                              selected?.fullName ||
                              "",
                          }));
                        }}
                      >
                        <option value="">Select manager</option>
                        {managers.map((mgr) => (
                          <option key={mgr.id} value={mgr.id}>
                            {mgr.displayName || mgr.name || mgr.fullName || mgr.email}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div id="edit-section-docs" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <FileText size={14} /> 5. Documentation
                  </h2>
                  <div className="space-y-4">
                    <EditInput
                      label="Project Name"
                      value={setupData.projectName}
                      onChange={(val) =>
                        setSetupData((prev) => ({ ...prev, projectName: val }))
                      }
                    />
                    <EditInput
                      label="Report Number"
                      value={setupData.reportNum}
                      onChange={(val) =>
                        setSetupData((prev) => ({ ...prev, reportNum: val }))
                      }
                    />
                    <EditInput
                      label="Contract Number"
                      value={setupData.contractNumber}
                      onChange={(val) =>
                        setSetupData((prev) => ({
                          ...prev,
                          contractNumber: val,
                        }))
                      }
                    />
                    <EditInput
                      label="P&ID Number"
                      value={setupData.pidNumber}
                      onChange={(val) =>
                        setSetupData((prev) => ({ ...prev, pidNumber: val }))
                      }
                    />
                  </div>
                </div>

                <div id="edit-section-schedule" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <Calendar size={14} /> 6. Scheduling & Status
                  </h2>
                  <div className="space-y-4">
                    <EditInput
                      label="Deployment Date"
                      type="date"
                      value={setupData.startDate}
                      onChange={(val) =>
                        setSetupData((prev) => ({ ...prev, startDate: val }))
                      }
                    />
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Operational Status
                      </label>
                      <select
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.status}
                        onChange={(e) =>
                          setSetupData((prev) => ({
                            ...prev,
                            status: e.target.value,
                          }))
                        }
                      >
                        {resolvedStatusOptions.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* STICKY BOTTOM ACTION DOCK */}
              <div className="lg:col-span-3 sticky bottom-4 z-30 rounded-2xl border border-slate-800 bg-[#070d1c]/95 px-6 py-4 backdrop-blur-xl shadow-2xl shadow-black/80 flex flex-col sm:flex-row items-center justify-between gap-4 mt-6">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse shrink-0" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-white">Project Modification</p>
                    <p className="text-[11px] text-slate-400 font-mono">ID: {setupData.projectId || "N/A"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => navigate("/admin/projects")}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-800 bg-slate-950 text-xs font-semibold text-slate-400 hover:text-white hover:border-slate-700 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={isUpdating}
                    type="submit"
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-orange-900/30 active:scale-95"
                  >
                    {isUpdating ? "Updating..." : "Update Project"}
                    <Save size={15} />
                  </button>
                </div>
              </div>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
};

const EditInput = ({ label, value, onChange, type = "text" }) => (
  <div className="space-y-2">
    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
      {label}
    </label>
    <input
      type={type}
      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all shadow-inner"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
);

export default ProjectEdit;
