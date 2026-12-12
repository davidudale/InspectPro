import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { db } from "../../../Auth/firebase";
import {
  collection,
  addDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  setDoc,
  serverTimestamp,
  where,
} from "firebase/firestore";
import {
  Shield,
  X,
  Building2,
  MapPin,
  Zap,
  Cog,
  Calendar,
  Briefcase,
  ArrowRight,
  ArrowLeft,
  Package,
  FileText,
  UserCheck,
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../../utils/toast";
import { useAuth } from "../../../Auth/AuthContext";

const buildUniqueCode = (prefix) => {
  const year = String(new Date().getFullYear()).slice(-2);
  const sequence = String(Math.floor(1 + Math.random() * 999)).padStart(3, "0");
  return `${prefix}/${year}/${sequence}`;
};

const buildChatParticipants = (project) =>
  [
    {
      key: "inspector",
      label: "Inspector",
      id: project.inspectorId,
      name: project.inspectorName,
    },
    {
      key: "supervisor",
      label: "Lead Inspector",
      id: project.supervisorId,
      name: project.supervisorName,
    },
    {
      key: "manager",
      label: "NDE Reviewer",
      id: project.managerId,
      name: project.managerName,
    },
  ].filter((participant) => participant.id || participant.name);

const buildChatParticipantIds = (project) =>
  [project.inspectorId, project.supervisorId, project.managerId].filter(Boolean);

const ProjectSetup = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // --- Master Directory State ---
  const [clients, setClients] = useState([]);
  const [locations, setLocations] = useState([]);
  const [inspectionTypes, setInspectionTypes] = useState([]);
  const [masterEquipment, setMasterEquipment] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [supervisor, setSupervisor] = useState([]);
  const [externalReviewers, setExternalReviewers] = useState([]);
  const [managers, setManagers] = useState([]);
  const [showPreview, setShowPreview] = useState(false);

  const normalizeTechniqueLabel = (tech = "") => {
    const normalized = String(tech).trim().toLowerCase();
    if (normalized === "utreport" || normalized === "ut report") {
      return "Ultrasonic Test";
    }
    return tech;
  };

  // --- Consolidated Project Manifest State ---
  const [setupData, setSetupData] = useState({
    projectId: `PRJ-${Math.floor(1000 + Math.random() * 9000)}`,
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
    reportNum: buildUniqueCode("PEL-WPQ"),
    contractNumber: buildUniqueCode("PEL-WPQ"),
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

  // --- 1. Real-time Synchronization across all Management Modules ---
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

    // Sync qualified Inspectors from Users Management
    const unsubInspectors = onSnapshot(
      query(collection(db, "users"), where("role", "==", "Inspector")),
      (snap) =>
        setInspectors(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );

    // Sync qualified Lead Inspectors from Users Management
    const unsubSupervisor = onSnapshot(
      query(collection(db, "users"), where("role", "==", "Lead Inspector")),
      (snap) =>
        setSupervisor(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );

    const unsubExternalReviewers = onSnapshot(
      query(collection(db, "users"), where("role", "==", "External_Reviewer")),
      (snap) =>
        setExternalReviewers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );

    // Sync qualified Managers from Users Management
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
      unsubSupervisor();
      unsubExternalReviewers();
      unsubManagers();
    };
  }, []);

  useEffect(() => {
    const schedulerPrefill = location.state?.schedulerPrefill;
    if (!schedulerPrefill) return;

    setSetupData((prev) => ({
      ...prev,
      clientId: schedulerPrefill.clientId || prev.clientId,
      clientName: schedulerPrefill.clientName || prev.clientName,
      locationId: schedulerPrefill.locationId || prev.locationId,
      locationName: schedulerPrefill.locationName || prev.locationName,
      inspectionTypeId: schedulerPrefill.inspectionTypeId || prev.inspectionTypeId,
      inspectionTypeCode:
        schedulerPrefill.inspectionTypeCode || prev.inspectionTypeCode,
      inspectionTypeName:
        schedulerPrefill.inspectionTypeName || prev.inspectionTypeName,
      selectedTechnique:
        schedulerPrefill.selectedTechnique || prev.selectedTechnique,
      equipmentId: schedulerPrefill.equipmentId || prev.equipmentId,
      equipmentTag: schedulerPrefill.equipmentTag || prev.equipmentTag,
      equipmentCategory:
        schedulerPrefill.equipmentCategory || prev.equipmentCategory,
    }));
  }, [location.state]);

  // --- 2. Relationship Filter Logic ---
  const availableLocations = locations.filter(
    (loc) => loc.clientId === setupData.clientId,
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
  const selectedProtocol = inspectionTypes.find(
    (t) => t.id === setupData.inspectionTypeId,
  );
  const authorizedTechniques = (selectedProtocol?.requiredTechniques || []).map(
    normalizeTechniqueLabel,
  );
  const isTechniqueRequired = authorizedTechniques.length > 0;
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
  const selectedExternalReviewerNames = externalReviewerFields
    .map((field) => setupData[field.nameKey])
    .filter(Boolean);
  const selectedExternalReviewerIds = externalReviewerFields
    .map((field) => setupData[field.idKey])
    .filter(Boolean);
  const availableExternalReviewers = externalReviewers.filter(
    (reviewer) =>
      setupData.clientId &&
      String(reviewer.clientId || "").trim() === String(setupData.clientId).trim(),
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

  // --- 3. Submission & Forwarding Logic ---
  // 1. Validation Logic (Triggers the Modal)
  // --- 3. Submission & Forwarding Logic ---
  const triggerPreview = (e) => {
    e.preventDefault();
    const hasDuplicateExternalReviewers =
      new Set(selectedExternalReviewerIds).size !== selectedExternalReviewerIds.length;
     
    // Cleaned up validation: ensure all required keys have values
    if (
      !setupData.projectName ||
      !setupData.clientId ||
      !setupData.inspectorId ||
      !setupData.equipmentId ||
      !setupData.supervisorId ||
      !setupData.externalReviewerId ||
      !setupData.managerId
    ) {
      toast.warn("Complete the manifest before continuing. Assign the client, asset, inspector, lead inspector, external reviewer, and manager.");
      return;
    }
    if (hasDuplicateExternalReviewers) {
      toast.warn("Duplicate external reviewers are not allowed. Please assign different reviewers.");
      return;
    }

    setShowPreview(true);
  };

  // 2. Final Submission Logic (Inside the Modal)
  const handleFinalConfirm = async () => {
    setIsSubmitting(true);
    try {
      const projectRef = doc(collection(db, "projects"));
      const reportNum = setupData.reportNum || buildUniqueCode("PEL-WPQ");
      const contractNumber =
        setupData.contractNumber || buildUniqueCode("PEL-WPQ");

      const assignedInspectorName = setupData.inspectorName || "Inspector";
      const projectPayload = {
        ...setupData,
        status: `Not started- Report With ${assignedInspectorName}`,
        reportNum,
        contractNumber,
        adminId: user?.uid || "",
        adminName: user?.displayName || user?.name || "System Admin",
        deploymentDate: serverTimestamp(),
      };

      await setDoc(projectRef, projectPayload);

      const chatThreadId = String(projectPayload.projectId || projectRef.id).trim();
      if (chatThreadId) {
        await setDoc(
          doc(db, "project_chats", chatThreadId),
          {
            projectId: projectPayload.projectId || chatThreadId,
            projectDocId: projectRef.id,
            projectName: projectPayload.projectName || "",
            clientName: projectPayload.clientName || projectPayload.client || "",
            participantIds: buildChatParticipantIds(projectPayload),
            participants: buildChatParticipants(projectPayload),
            lastMessageText: `Project forwarded to ${assignedInspectorName}.`,
            lastMessageSenderId: user?.uid || "",
            lastMessageSenderName: user?.displayName || user?.name || user?.email || "System Admin",
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );

        await setDoc(
          doc(collection(db, "project_chats", chatThreadId, "messages")),
          {
            text: `Project forwarded to ${assignedInspectorName}. Chat activated for the assigned review team.`,
            projectId: projectPayload.projectId || chatThreadId,
            projectDocId: projectRef.id,
            userId: user?.uid || "",
            userEmail: user?.email || "",
            userName: user?.displayName || user?.name || user?.email || "System Admin",
            userRole: user?.role || "Admin",
            timestamp: serverTimestamp(),
          },
        );
      }

      await addDoc(collection(db, "activity_logs"), {
        message: `Project Deployed: ${setupData.projectName}`,
        target: setupData.projectId,
        userEmail: user?.email || "system@local",
        type: "info",
        timestamp: serverTimestamp(),
      });

      // Inspector-targeted log so InspectionDashboard feed updates instantly.
      const targetInspectorIds =
        Array.isArray(setupData.inspectorIds) && setupData.inspectorIds.length > 0
          ? setupData.inspectorIds
          : setupData.inspectorId
            ? [setupData.inspectorId]
            : [];

      const selectedInspectors = inspectors.filter((ins) =>
        targetInspectorIds.includes(ins.id),
      );

      if (selectedInspectors.length > 0) {
        await Promise.all(
          selectedInspectors.map((ins) =>
            addDoc(collection(db, "activity_logs"), {
              message: `New Inspection Sent: ${setupData.projectName}`,
              target: setupData.projectId,
              userEmail: ins?.email || "",
              userId: ins?.id || "",
              type: "alert",
              timestamp: serverTimestamp(),
            }),
          ),
        );
      }

      toast.success(`Project forwarded to ${setupData.inspectorName}.`);
      navigate("/admin/projects");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to forward the project."));
    } finally {
      setIsSubmitting(false);
      setShowPreview(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      <AdminNavbar />
      <div className="flex flex-1">
        <AdminSidebar />
        <main className="flex-1 ml-16 min-h-screen lg:ml-64 p-4 sm:p-6 lg:p-8 bg-slate-950">
          <div className="max-w-6xl mx-auto ">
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
                    <Shield className="text-orange-500" /> Project Initialization
                  </h1>
                </div>
                <div className="flex items-center gap-3">
                  <span className="px-3.5 py-1.5 rounded-xl border border-slate-800 bg-slate-900/80 text-xs font-mono uppercase tracking-wider text-slate-400">
                    ID: <strong className="text-white">{setupData.projectId}</strong>
                  </span>
                </div>
              </div>

              {/* Quick Jump Section Navigation */}
              <div className="flex items-center gap-2 overflow-x-auto pt-6 scrollbar-none">
                <a
                  href="#section-client"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  1. Client & Facility
                </a>
                <a
                  href="#section-personnel"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  2. Personnel Assignment
                </a>
                <a
                  href="#section-inspection"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  3. Inspection Type & Schedule
                </a>
                <a
                  href="#section-equipment"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs font-medium text-slate-400 hover:text-white hover:border-orange-500/50 transition-all shrink-0"
                >
                  4. Equipment
                </a>
              </div>
            </header>

            <form
              onSubmit={triggerPreview} className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              <div className="lg:col-span-2 space-y-6">
                {/* SECTION 1: CLIENT & FACILITY (LINKED) */}
                <div id="section-client" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md scroll-mt-24">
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
                          setSetupData({
                            ...setupData,
                            clientId: e.target.value,
                            clientName: selected?.name || "",
                            // NEW: Capturing the logo from the selected client object
                            clientLogo: selected?.logo || "",
                            locationId: "",
                            locationName: "",
                            locationLogo: "",
                            ...clearedExternalReviewerAssignments,
                          });
                        }}
                      >
                        <option value="">Select Client...</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Project Name
                      </label>
                      <div className="flex gap-3">
                        {/* NEW: Logo Preview Badge */}
                        {setupData.clientLogo && (
                          <div className="h-[52px] w-[52px] flex-shrink-0 bg-white rounded-xl p-1 border border-slate-800 flex items-center justify-center overflow-hidden shadow-lg animate-in zoom-in-50 duration-300">
                            <img
                              src={setupData.clientLogo}
                              alt="Client Logo"
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                        )}
                        <input
                          required
                          className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                          placeholder="e.g. Tank 01 Annual NDT"
                          value={setupData.projectName}
                          onChange={(e) =>
                            setSetupData({
                              ...setupData,
                              projectName: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Facility/Location
                      </label>
                      <select
                        required
                        disabled={!setupData.clientId}
                        className={`w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white ${!setupData.clientId && "opacity-30"}`}
                        value={setupData.locationId}
                        onChange={(e) => {
                          const selected = locations.find(
                            (l) => l.id === e.target.value,
                          );
                          setSetupData({
                            ...setupData,
                            locationId: e.target.value,
                            locationName: selected?.name || "",
                            locationLogo: selected?.logo || "",
                          });
                        }}
                      >
                        <option value="">Select Facility...</option>
                        {availableLocations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Report Number
                      </label>
                      <input
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                        placeholder="e.g. PEL-WPQ/25/002"
                        value={setupData.reportNum}
                        onChange={(e) =>
                          setSetupData({
                            ...setupData,
                            reportNum: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        Contract Number
                      </label>
                      <input
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                        placeholder="e.g. WPO-PR-SOR-00002"
                        value={setupData.contractNumber}
                        onChange={(e) =>
                          setSetupData({
                            ...setupData,
                            contractNumber: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                        P & ID Number / DWG No.
                      </label>
                      <input
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                        placeholder="e.g. BNO-MABU-300-CS-4018-10043-001"
                        value={setupData.pidNumber}
                        onChange={(e) =>
                          setSetupData({
                            ...setupData,
                            pidNumber: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>

                {/*  <div className="mt-6 bg-slate-950/60 border border-slate-800 rounded-2xl p-4">
                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                      Client Logo (Optional)
                    </label>
                    <div className="mt-3 flex items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              setSetupData({
                                ...setupData,
                                clientLogo: reader.result,
                              });
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {setupData.clientLogo && (
                        <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                          Logo attached
                        </span>
                      )}
                    </div>
                  </div>*/}
                </div>

                

                {/* SECTION 3: INSPECTOR ASSIGNMENT (USER MANAGEMENT) */}
                <div id="section-personnel" className="flex justify-between space-x-2 scroll-mt-24">
                  <div className="bg-slate-900/40 border  m w-full border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <UserCheck size={14} /> 3. Assign Inspection
                  </h2>
                  <select
                    required
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                    value={setupData.inspectorId}
                    onChange={(e) => {
                      const selected = inspectors.find(
                        (ins) => ins.id === e.target.value,
                      );
                      const assignedInspectorName =
                        selected?.name ||
                        selected?.displayName ||
                        selected?.fullName ||
                        "Technical Resource";
                      setSetupData({
                        ...setupData,
                        inspectorId: e.target.value,
                        inspectorName: assignedInspectorName,
                        status: `Not started- Report With ${assignedInspectorName}`,
                      });
                    }}
                  >
                    <option value="">Choose Assigned Inspector...</option>
                    {inspectors.map((ins) => (
                      <option key={ins.id} value={ins.id}>
                        {ins.name || ins.displayName || ins.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="bg-slate-900/40 border w-full border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <UserCheck size={14} /> 3. Assign Reviewer
                  </h2>
                  <select
                    required
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                    value={setupData.supervisorId}
                    onChange={(e) => {
                      const selected = supervisor.find(
                        (ins) => ins.id === e.target.value,
                      );
                      setSetupData({
                        ...setupData,
                        supervisorId: e.target.value,
                        supervisorName:
                          selected?.displayName ||
                          selected?.name ||
                          selected?.fullName ||
                          "Technical Resource",
                      });
                    }}
                  >
                    <option value="">Choose Lead Inspector...</option>
                    {supervisor.map((ins) => (
                      <option key={ins.id} value={ins.id}>
                        {ins.name || ins.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                 
                </div>
               
                <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <UserCheck size={14} /> 4. Assign NDE Reviewer
                  </h2>
                  <select
                    required
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                    value={setupData.managerId}
                    onChange={(e) => {
                      const selected = managers.find(
                        (mgr) => mgr.id === e.target.value,
                      );
                      setSetupData({
                        ...setupData,
                        managerId: e.target.value,
                        managerName:
                          selected?.displayName ||
                          selected?.name ||
                          selected?.fullName ||
                          "Manager",
                      });
                    }}
                  >
                    <option value="">Choose NDE Reviewer...</option>
                    {managers.map((mgr) => (
                      <option key={mgr.id} value={mgr.id}>
                        {mgr.name || mgr.displayName || mgr.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                
                 <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] backdrop-blur-md">
                   <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <UserCheck size={14} /> 5. Assign External Reviewers
                   </h2>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     {externalReviewerFields.map((field) => (
                       <div key={field.idKey} className="space-y-2">
                         <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                           {field.label}
                         </label>
                          <select
                           required={field.required}
                           disabled={!setupData.clientId}
                           className={`w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white ${!setupData.clientId ? "opacity-40 cursor-not-allowed" : ""}`}
                             value={setupData[field.idKey]}
                             onChange={(e) => {
                               const selectedReviewerId = e.target.value;
                               const fieldReviewers = getAvailableExternalReviewersForField(
                                 field.idKey,
                               );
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
                              const selected = fieldReviewers.find(
                                (reviewer) => reviewer.id === selectedReviewerId,
                              );
                              setSetupData({
                                ...setupData,
                                [field.idKey]: selectedReviewerId,
                                [field.nameKey]:
                                  selected?.displayName ||
                                  selected?.name ||
                                  selected?.fullName ||
                                  (selectedReviewerId ? "External Reviewer" : ""),
                              });
                            }}
                         >
                            <option value="">
                              {setupData.clientId
                                ? "Choose External Reviewer..."
                                : "Select Client First..."}
                            </option>
                            {getAvailableExternalReviewersForField(field.idKey).map((reviewer) => (
                              <option key={reviewer.id} value={reviewer.id}>
                                {reviewer.name || reviewer.displayName || reviewer.fullName}
                              </option>
                           ))}
                         </select>
                       </div>
                     ))}
                   </div>
                 </div>
              </div>

              {/* SIDEBAR: TECHNICAL STANDARDS & DEPLOYMENT */}
              <div className="space-y-6">
                <div id="section-inspection" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] space-y-6 shadow-xl scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] flex items-center gap-2">
                    <Zap size={14} /> 4. Inspection Type
                  </h2>

                  <div className="space-y-2">
                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                      Inspection Code
                    </label>
                      <select
                        required
                        className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white"
                        value={setupData.inspectionTypeId}
                        onChange={(e) => {
                          const selected = inspectionTypes.find(
                            (t) => t.id === e.target.value,
                          );
                          const templateName =
                            selected?.fullName || selected?.title || "";
                          const hasTechniques =
                            (selected?.requiredTechniques || []).length > 0;
                          setSetupData({
                            ...setupData,
                            inspectionTypeId: e.target.value,
                            inspectionTypeCode: selected?.title || "",
                            inspectionTypeName: selected?.fullName || "",
                            selectedTechnique: hasTechniques
                              ? ""
                              : normalizeTechniqueLabel(
                                  templateName || selected?.title || "",
                                ),
                            reportTemplate: templateName || selected?.title || "",
                          });
                        }}
                      >
                      <option value="">Select Code...</option>
                      {inspectionTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} - {t.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                      Specific Technique
                    </label>
                    <select
                      required={isTechniqueRequired}
                      disabled={!setupData.inspectionTypeId || !isTechniqueRequired}
                      className={`w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white ${(!setupData.inspectionTypeId || !isTechniqueRequired) && "opacity-30"}`}
                      value={setupData.selectedTechnique}
                      onChange={(e) =>
                        setSetupData({
                          ...setupData,
                          selectedTechnique: normalizeTechniqueLabel(
                            e.target.value,
                          ),
                        })
                      }
                    >
                      <option value="">Select Technique...</option>
                      {authorizedTechniques.map((tech, index) => (
                        <option key={index} value={tech}>
                          {tech}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2 pt-4 border-t border-slate-800">
                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest px-1">
                      Schedule Start
                    </label>
                    <input
                      type="date"
                      required
                      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                      value={setupData.startDate}
                      onChange={(e) =>
                        setSetupData({
                          ...setupData,
                          startDate: e.target.value,
                        })
                      }
                    />
                  </div>
                  {/* SECTION 2: ASSET MANAGEMENT INTEGRATION */}
                <div id="section-equipment" className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] scroll-mt-24">
                  <h2 className="text-[10px] font-bold text-orange-500 uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
                    <Package size={14} /> 2. Select Equipment
                  </h2>
                  <select
                    required
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white cursor-pointer"
                    value={setupData.equipmentId}
                    onChange={(e) => {
                      const selected = masterEquipment.find(
                        (eq) => eq.id === e.target.value,
                      );
                      setSetupData({
                        ...setupData,
                        equipmentId: e.target.value,
                        equipmentTag: selected?.tagNumber || "",
                        equipmentCategory: selected?.assetType || "",
                      });
                    }}
                  >
                    <option value="">Assign Asset Tag...</option>
                    {masterEquipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.tagNumber} - {eq.assetType}
                      </option>
                    ))}
                  </select>
                </div>
                </div>

                <button
                  disabled={isSubmitting}
                  type="submit"
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white py-6 rounded-[2.5rem] font-bold uppercase text-[11px] tracking-[0.3em] flex items-center justify-center gap-3 transition-all shadow-2xl active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? "Syncing Modules..." : "Forward to Inspector"}{" "}
                  <ArrowRight size={18} />
                </button>
              </div>

              {/* STICKY BOTTOM ACTION DOCK */}
              <div className="lg:col-span-3 sticky bottom-4 z-30 rounded-2xl border border-slate-800 bg-[#070d1c]/95 px-6 py-4 backdrop-blur-xl shadow-2xl shadow-black/80 flex flex-col sm:flex-row items-center justify-between gap-4 mt-6">
                <div className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse shrink-0" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-white">Project Initialization</p>
                    <p className="text-[11px] text-slate-400 font-mono">ID: {setupData.projectId || "Pending"}</p>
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
                    disabled={isSubmitting}
                    type="submit"
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-orange-900/30 active:scale-95"
                  >
                    {isSubmitting ? "Syncing Modules..." : "Forward to Inspector"}
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </form>
          </div>
        </main>
      </div>
      {/* PREVIEW MODAL */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-xl p-4 animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-[3rem] p-10 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-orange-500 to-transparent opacity-50" />
            
            <header className="flex justify-between items-center mb-8">
              <div>
                <h2 className="text-2xl font-bold text-white uppercase tracking-tighter flex items-center gap-3">
                  <FileText className="text-orange-500" /> Project Initiation
                </h2>
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">Project ID: {setupData.projectId}</p>
              </div>
              <button onClick={() => setShowPreview(false)} className="p-2 hover:bg-slate-800 rounded-full text-slate-500 transition-colors">
                <X size={24} />
              </button>
            </header>

            <div className="grid grid-cols-2 gap-8 mb-10">
              <PreviewItem label="Project Name" value={setupData.projectName} icon={<Briefcase size={14}/>} />
              <PreviewItem label="Client" value={setupData.clientName} icon={<Building2 size={14}/>} />
              <PreviewItem label="Asset" value={setupData.equipmentTag} icon={<Package size={14}/>} />
              <PreviewItem label="Technique" value={setupData.selectedTechnique} icon={<Zap size={14}/>} />
              <PreviewItem label="Assigned Inspector" value={setupData.inspectorName} icon={<UserCheck size={14}/>} />
              <PreviewItem label="Lead Inspector" value={setupData.supervisorName} icon={<UserCheck size={14}/>} />
              <PreviewItem label="External Reviewers" value={selectedExternalReviewerNames.join(", ")} icon={<UserCheck size={14}/>} />
              <PreviewItem label="Assigned Manager" value={setupData.managerName} icon={<UserCheck size={14}/>} />
              <PreviewItem label="Schedule Start" value={setupData.startDate} icon={<Calendar size={14}/>} />
              <PreviewItem label="Report Number" value={setupData.reportNum} icon={<FileText size={14}/>} />
              <PreviewItem label="Contract Number" value={setupData.contractNumber} icon={<Briefcase size={14}/>} />
              <PreviewItem label="P & ID / DWG No." value={setupData.pidNumber} icon={<FileText size={14}/>} />
            </div>

            <div className="flex gap-4">
              <button 
                onClick={() => setShowPreview(false)}
                className="flex-1 py-5 rounded-2xl text-[10px] font-bold uppercase tracking-widest text-slate-500 hover:bg-slate-800 transition-all"
              >
                Back to Edit
              </button>
              <button 
                onClick={handleFinalConfirm}
                disabled={isSubmitting}
                className="flex-[2] bg-orange-600 hover:bg-orange-700 text-white py-5 rounded-3xl font-black uppercase text-[11px] tracking-[0.2em] flex items-center justify-center gap-3 shadow-xl shadow-orange-900/20 active:scale-95 disabled:opacity-50 transition-all"
              >
                {isSubmitting ? "Processing..." : "Confirm & Forward"}
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


export default ProjectSetup;

const PreviewItem = ({ label, value, icon }) => (
  <div className="space-y-1">
    <label className="text-[9px] font-black text-slate-600 uppercase tracking-widest flex items-center gap-2">
      {icon} {label}
    </label>
    <p className="text-sm font-bold text-white uppercase truncate">{value || "Not Assigned"}</p>
  </div>
);


