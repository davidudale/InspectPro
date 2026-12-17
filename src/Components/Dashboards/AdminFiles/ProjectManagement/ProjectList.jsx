import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "../../../Auth/firebase";
import { useAuth } from "../../../Auth/AuthContext";
import { collection, doc, onSnapshot, query, updateDoc } from "firebase/firestore";
import { 
  Briefcase, ArrowUpRight, Users, Edit3, ShieldAlert,
  ChevronLeft, ChevronRight, Eye, X
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import SuperAdminNavbar from "../../SuperAdminNavbar";
import SuperAdminSidebar from "../../SuperAdminSidebar";
import ControlCenterTableShell from "../../../Common/ControlCenterTableShell";
import TableQueryControls from "../../../Common/TableQueryControls";
import { groupRowsByOption, TABLE_GROUP_NONE } from "../../../../utils/tableGrouping";
import { distinctRowsByLatest } from "../../../../utils/distinctRows";

const ProjectList = () => {
  const { user } = useAuth();

  const getNavbarAndSidebar = () => {
    if (user?.role === "Super_Admin") {
      return { navbar: <SuperAdminNavbar />, sidebar: <SuperAdminSidebar /> };
    }
    return { navbar: <AdminNavbar />, sidebar: <AdminSidebar /> };
  };

  const { navbar, sidebar } = getNavbarAndSidebar();

  const formatDateTime = (value) => {
    if (!value) return "N/A";
    if (typeof value?.toDate === "function") {
      return value.toDate().toLocaleString();
    }
    if (value instanceof Date) {
      return value.toLocaleString();
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? "N/A" : parsed.toLocaleString();
  };
  const toMillis = (value) => {
    if (!value) return 0;
    if (typeof value === "number") return value;
    if (typeof value === "string") {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
    if (typeof value?.toMillis === "function") return value.toMillis();
    if (typeof value?.toDate === "function") return value.toDate().getTime();
    return 0;
  };
  const getRowTimestamp = (row) =>
    row?.updatedAt ||
    row?.lastUpdated ||
    row?.createdAt ||
    row?.timestamp ||
    row?.startDate ||
    0;
  const getProjectStartDate = (project) =>
    project?.startDate ||
    project?.deploymentDate ||
    project?.inspectionStartedAt ||
    project?.createdAt ||
    project?.timestamp ||
    null;
  const getProjectEndDate = (project) => {
    return (
      project?.inspectionEndDate ||
      project?.approvedAt ||
      project?.confirmedAt ||
      project?.confirmationDate ||
      project?.updatedAt ||
      project?.lastUpdated ||
      null
    );
  };
  const getInspectionType = (project) =>
    project?.selectedTechnique ||
    project?.report?.general?.selectedTechnique ||
    project?.inspectionTypeName ||
    project?.report?.general?.inspectionTypeName ||
    project?.inspectionTypeCode ||
    project?.report?.general?.inspectionTypeCode ||
    project?.reportTemplate ||
    "N/A";
  const getPendingConfirmationSubmittedAt = (project) =>
    project?.report?.updatedAt ||
    project?.updatedAt ||
    project?.lastUpdated ||
    project?.inspectionStartedAt ||
    null;
  const getInspectionBy = (project) =>
    project?.inspectorName ||
    project?.assignedInspectorName ||
    project?.report?.signoff?.inspector ||
    project?.report?.submittedBy ||
    "N/A";
  const getLatestExternalDecision = (project) =>
    latestExternalDecisionByProject.get(project?.id || "") ||
    latestExternalDecisionByProject.get(project?.projectId || "") ||
    null;
  const getDecisionAt = (project) =>
    (() => {
      const latestExternalDecision = getLatestExternalDecision(project);
      const externalDecision = String(latestExternalDecision?.decision || "")
        .trim()
        .toLowerCase();

      if (externalDecision === "approved" || externalDecision === "rejected") {
        return (
          latestExternalDecision?.createdAt ||
          latestExternalDecision?.updatedAt ||
          latestExternalDecision?.adminUpdatedAt ||
          null
        );
      }

      const normalizedStatus = String(getOperationalStatus(project) || "").trim().toLowerCase();

      if (
        normalizedStatus === "report accepted" ||
        normalizedStatus === "reported accepted"
      ) {
        return (
          project?.reportAcceptedAt ||
          project?.acceptedAt ||
          project?.approvedAt ||
          project?.confirmedAt ||
          project?.confirmationDate ||
          project?.updatedAt ||
          project?.lastUpdated ||
          null
        );
      }

      if (
        normalizedStatus === "report rejected" ||
        normalizedStatus === "reported rejected"
      ) {
        return (
          project?.reportRejectedAt ||
          project?.rejectedAt ||
          project?.returnedAt ||
          project?.declinedAt ||
          project?.updatedAt ||
          project?.lastUpdated ||
          null
        );
      }

      return (
        project?.approvedAt ||
        project?.confirmedAt ||
        project?.confirmationDate ||
        project?.returnedAt ||
        project?.rejectedAt ||
        project?.declinedAt ||
        null
      );
    })();
  const getDecisionBy = (project) =>
    (() => {
      const latestExternalDecision = getLatestExternalDecision(project);
      const externalDecision = String(latestExternalDecision?.decision || "")
        .trim()
        .toLowerCase();

      if (externalDecision === "approved" || externalDecision === "rejected") {
        return (
          latestExternalDecision?.externalReviewerName ||
          latestExternalDecision?.externalReviewerEmail ||
          latestExternalDecision?.createdBy ||
          "N/A"
        );
      }

      const normalizedStatus = String(getOperationalStatus(project) || "").trim().toLowerCase();

      if (
        normalizedStatus === "report accepted" ||
        normalizedStatus === "reported accepted"
      ) {
        return (
          project?.reportAcceptedBy ||
          project?.acceptedBy ||
          project?.approvedBy ||
          project?.confirmedBy ||
          "N/A"
        );
      }

      if (
        normalizedStatus === "report rejected" ||
        normalizedStatus === "reported rejected"
      ) {
        return (
          project?.reportRejectedBy ||
          project?.rejectedBy ||
          project?.returnedBy ||
          project?.declinedBy ||
          "N/A"
        );
      }

      return (
        project?.approvedBy ||
        project?.confirmedBy ||
        project?.returnedBy ||
        project?.rejectedBy ||
        project?.declinedBy ||
        "N/A"
      );
    })();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [feedbackEntries, setFeedbackEntries] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [groupBy, setGroupBy] = useState(TABLE_GROUP_NONE);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedProjectDetails, setSelectedProjectDetails] = useState(null);
  const itemsPerPage = 10;
  const persistedSubmissionIdsRef = useRef(new Set());

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, groupBy]);

  useEffect(() => {
    if (!selectedProjectDetails) return undefined;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSelectedProjectDetails(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedProjectDetails]);

  useEffect(() => {
    const q = query(collection(db, "projects"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const projectsData = snapshot.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .sort(
          (a, b) => toMillis(getRowTimestamp(b)) - toMillis(getRowTimestamp(a)),
        );
      setProjects(projectsData);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const feedbackQuery = query(collection(db, "external_feedback"));
    const unsubscribe = onSnapshot(feedbackQuery, (snapshot) => {
      setFeedbackEntries(
        snapshot.docs.map((docItem) => ({
          id: docItem.id,
          ...docItem.data(),
        })),
      );
    });

    return () => unsubscribe();
  }, []);

  const getOperationalStatus = (project) => {
    const topLevelStatus = String(project?.status || "").trim();
    const reportStatus = String(project?.report?.status || "").trim();
    const topLower = topLevelStatus.toLowerCase();
    const reportLower = reportStatus.toLowerCase();

    // Primary source: top-level project workflow status (kept in sync across stages).
    if (topLevelStatus) {
      return topLevelStatus;
    }

    // Fallback for legacy rows where top-level status has not been synchronized yet.
    if (reportStatus && !["draft", "new"].includes(reportLower)) {
      return reportStatus;
    }

    // Safety fallback for rows where start timestamp exists but status text was not synchronized.
    if (
      project?.inspectionStartedAt &&
      (topLower.startsWith("not started") || !topLevelStatus)
    ) {
      return `In Progress - ${project?.inspectorName || "Inspector"}`;
    }

    return "Planned";
  };

  const getReportViewCode = (project) => {
    const reportViewMode = String(project?.reportViewMode || "").trim().toLowerCase();
    const reportViewStatus = String(
      project?.status || getOperationalStatus(project) || project?.report?.status || "",
    ).trim().toLowerCase();
    return reportViewMode === "external" ||
      ["client review in progress", "report accepted", "report rejected"].includes(reportViewStatus)
      ? "External"
      : "Internal";
  };

  useEffect(() => {
    projects.forEach((project) => {
      const normalizedStatus = String(getOperationalStatus(project) || "").trim().toLowerCase();
      if (!normalizedStatus.startsWith("pending confirmation")) {
        return;
      }

      if (
        project?.submittedAt ||
        project?.reportSubmittedAt ||
        project?.report?.submittedAt ||
        persistedSubmissionIdsRef.current.has(project.id)
      ) {
        return;
      }

      const submittedAt = getPendingConfirmationSubmittedAt(project);
      const submittedBy =
        project?.submittedBy ||
        project?.report?.submittedBy ||
        project?.inspectorName ||
        project?.assignedInspectorName ||
        "";

      if (!submittedAt || !submittedBy) {
        return;
      }

      persistedSubmissionIdsRef.current.add(project.id);
      updateDoc(doc(db, "projects", project.id), {
        submittedAt,
        submittedBy,
      }).catch(() => {
        persistedSubmissionIdsRef.current.delete(project.id);
      });
    });
  }, [projects]);

  const getOperationalStatusBadgeTheme = (status) => {
    const normalizedStatus = String(status || "").trim().toLowerCase();

    if (
      normalizedStatus.startsWith("report accepted") ||
      normalizedStatus.startsWith("reported accepted") ||
      normalizedStatus === "approved"
    ) {
      return {
        wrapper:
          "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 shadow-[0_0_0_1px_rgba(16,185,129,0.08)]",
        dot: "bg-emerald-400",
      };
    }

    if (
      normalizedStatus.startsWith("report rejected") ||
      normalizedStatus.startsWith("reported rejected") ||
      normalizedStatus.includes("rejected")
    ) {
      return {
        wrapper:
          "border-rose-400/40 bg-rose-500/15 text-rose-200 shadow-[0_0_0_1px_rgba(244,63,94,0.08)]",
        dot: "bg-rose-400",
      };
    }

    if (normalizedStatus.includes("returned for correction")) {
      return {
        wrapper:
          "border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]",
        dot: "bg-sky-400",
      };
    }

    if (normalizedStatus.includes("client review")) {
      return {
        wrapper:
          "border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]",
        dot: "bg-sky-400",
      };
    }

    if (
      normalizedStatus.startsWith("passed and forwarded") ||
      normalizedStatus.startsWith("pending confirmation")
    ) {
      return {
        wrapper:
          "border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]",
        dot: "bg-sky-400",
      };
    }

    if (normalizedStatus.startsWith("in progress")) {
      return {
        wrapper:
          "border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]",
        dot: "bg-sky-400",
      };
    }

    if (normalizedStatus.startsWith("not started")) {
      return {
        wrapper:
          "border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]",
        dot: "bg-sky-400",
      };
    }

    if (normalizedStatus === "planned") {
      return {
        wrapper:
          "border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]",
        dot: "bg-sky-400",
      };
    }

    return {
        wrapper:
          "border-sky-400/40 bg-sky-500/15 text-sky-200 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]",
        dot: "bg-sky-400",
      };
  };

  const filteredProjects = useMemo(() => {
    const normalizedSearch = searchTerm.toLowerCase();

    const sortedRows = [...projects]
      .filter(
        (project) =>
          project.projectName?.toLowerCase().includes(normalizedSearch) ||
          (project.clientName || project.client || "")
            .toLowerCase()
            .includes(normalizedSearch) ||
          project.projectId?.toLowerCase().includes(normalizedSearch),
      )
      .filter(
        (project) =>
          statusFilter === "all" ||
          String(getOperationalStatus(project)).toLowerCase() === statusFilter,
      )
      .sort(
        (a, b) => toMillis(getRowTimestamp(b)) - toMillis(getRowTimestamp(a)),
      );
    return distinctRowsByLatest(
      sortedRows,
      (project) => project.id || project.projectId,
      (project) => toMillis(getRowTimestamp(project)),
    );
  }, [projects, searchTerm, statusFilter]);

  const latestExternalDecisionByProject = useMemo(() => {
    const nextMap = new Map();

    feedbackEntries.forEach((entry) => {
      const projectDocId = String(entry.projectDocId || "").trim();
      const projectCode = String(entry.projectId || "").trim();
      const decision = String(entry.decision || "").trim().toLowerCase();
      const entryTimestamp = Math.max(
        toMillis(entry.createdAt),
        toMillis(entry.updatedAt),
        toMillis(entry.adminUpdatedAt),
      );

      if (!["approved", "rejected"].includes(decision)) {
        return;
      }

      const latestForDoc = projectDocId ? nextMap.get(projectDocId) : null;
      const latestForCode = projectCode ? nextMap.get(projectCode) : null;

      if (
        projectDocId &&
        (!latestForDoc ||
          entryTimestamp >=
            Math.max(
              toMillis(latestForDoc.createdAt),
              toMillis(latestForDoc.updatedAt),
              toMillis(latestForDoc.adminUpdatedAt),
            ))
      ) {
        nextMap.set(projectDocId, entry);
      }

      if (
        projectCode &&
        (!latestForCode ||
          entryTimestamp >=
            Math.max(
              toMillis(latestForCode.createdAt),
              toMillis(latestForCode.updatedAt),
              toMillis(latestForCode.adminUpdatedAt),
            ))
      ) {
        nextMap.set(projectCode, entry);
      }
    });

    return nextMap;
  }, [feedbackEntries]);

  const projectsWithIndex = useMemo(
    () => filteredProjects.map((project, idx) => ({ ...project, globalIndex: idx + 1 })),
    [filteredProjects],
  );

  const totalPages = Math.ceil(filteredProjects.length / itemsPerPage) || 1;
  const validCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = (validCurrentPage - 1) * itemsPerPage;

  const pagedProjects = useMemo(
    () => projectsWithIndex.slice(startIndex, startIndex + itemsPerPage),
    [projectsWithIndex, startIndex, itemsPerPage],
  );

  const groupedProjects = useMemo(
    () =>
      groupRowsByOption(pagedProjects, groupBy, [
        {
          value: "status",
          label: "Operational Status",
          getValue: (project) => getOperationalStatus(project),
          emptyLabel: "Unknown Status",
        },
        {
          value: "client",
          label: "Client",
          getValue: (project) => project.clientName || project.client,
          emptyLabel: "Unassigned Client",
        },
      ]),
    [pagedProjects, groupBy],
  );

  const statusOptions = useMemo(
    () =>
      Array.from(new Set(projects.map((project) => getOperationalStatus(project)).filter(Boolean))),
    [projects],
  );
  const reportReturnObservation = selectedProjectDetails
    ? selectedProjectDetails.reportReturnObservation ||
      selectedProjectDetails.reportReturnNote ||
      selectedProjectDetails.returnObservation ||
      selectedProjectDetails.returnNote ||
      selectedProjectDetails.internalReviewComment ||
      selectedProjectDetails.externalFeedbackLatestMessage ||
      selectedProjectDetails.report?.returnNote ||
      selectedProjectDetails.report?.returnObservation ||
      "No return observation recorded."
    : "";

  return (
    <>
      <ControlCenterTableShell
        navbar={navbar}
        sidebar={sidebar}
        title="Project Directory"
        subtitle="Monitor every project, review lifecycle status, and open admin actions from one grid."
        icon={<Briefcase size={18} />}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search by ID, client, or project name..."
        summary={`${filteredProjects.length} Project${filteredProjects.length === 1 ? "" : "s"}`}
        loading={false}
        hasData={filteredProjects.length > 0}
        emptyTitle="No Active Projects Found"
        emptyDescription="Projects created in setup will appear here for editing, deletion, and preview."
        toolbar={
          <TableQueryControls
            filters={[
              {
                key: "status",
                label: "Status Filter",
                value: statusFilter,
                onChange: setStatusFilter,
                options: [
                  { value: "all", label: "All Statuses" },
                  ...statusOptions.map((status) => ({
                    value: status.toLowerCase(),
                    label: status,
                  })),
                ],
              },
            ]}
            groupBy={groupBy}
            onGroupByChange={setGroupBy}
            groupOptions={[
              { value: TABLE_GROUP_NONE, label: "No Grouping" },
              { value: "status", label: "Operational Status" },
              { value: "client", label: "Client" },
            ]}
          >
            <div className="flex items-center justify-end">
              <button 
                onClick={() => navigate("/projects")}
                className="w-full md:w-auto bg-orange-600 hover:bg-orange-700 text-white px-6 py-3 rounded-2xl shadow-lg shadow-orange-900/20 transition-all flex items-center justify-center gap-2 font-bold uppercase text-[10px] tracking-widest active:scale-95"
              >
                <Briefcase size={14} /> Add Project
              </button>
            </div>
          </TableQueryControls>
        }
        
      >
        
        <div className="table-scroll-region max-h-[calc(100vh-23rem)] min-h-[340px] overflow-auto">
          <table className="w-full min-w-[1050px] text-left">
            <thead className="sticky top-0 z-20 bg-[#0b1326] shadow-sm shadow-black/50">
              <tr className="border-b border-slate-800/80 bg-[#0b1326]">
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap ">S/N</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Project Name</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Project ID</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Inspection Type</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Client & Industry</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Facility Location</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Operational Status</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Inspection By</th>
                <th className="bg-[#0b1326] px-3 py-1 text-xs font-semibold text-slate-300 uppercase tracking-wider whitespace-nowrap">Report View</th>
                <th className="bg-[#0b1326] px-3 py-1 text-right text-xs font-semibold text-slate-300 uppercase tracking-wider">Administrative Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {groupedProjects.map((group) => (
                <React.Fragment key={group.key}>
                  {groupBy !== TABLE_GROUP_NONE ? (
                    <tr className="bg-[#08101f]">
                      <td
                        colSpan="7"
                        className="px-3 py-3 text-xs font-bold uppercase tracking-wider text-orange-400"
                      >
                        {group.label} ({group.items.length})
                      </td>
                    </tr>
                  ) : null}
                          {group.items.map((project) => {
                            const operationalStatus = getOperationalStatus(project);
                            const inspectionBy = getInspectionBy(project);
                            const statusBadgeTheme = getOperationalStatusBadgeTheme(
                              operationalStatus,
                            );
                            const isReportAccepted =
                              String(operationalStatus || "").trim().toLowerCase() ===
                              "report accepted";
                            const isClientReviewInProgress =
                              String(operationalStatus || "").trim().toLowerCase() ===
                              "client review in progress";
                            const isEditLocked = isReportAccepted || isClientReviewInProgress;
                            const editLockMessage = isReportAccepted
                              ? "Editing is unavailable after report acceptance"
                              : "Edit locked during client review";
                            return (
                        <tr key={project.id} className="group hover:bg-white/5 transition-colors">
                          <td className="px-3 py-1 text-sm font-semibold text-slate-300">
                            {project.globalIndex}
                          </td>
                          <td className="px-3 py-1">
                            <div className="flex items-center gap-4">
                              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-orange-500 group-hover:border-orange-500/50 transition-all shadow-inner">
                                <Briefcase size={18} />
                              </div>
                              <div>
                                <p className="text-sm font-bold text-white uppercase tracking-tight group-hover:text-orange-500 transition-colors">
                                  {project.projectName}
                                </p>

                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-1">
                            <div className="flex items-center gap-4">

                              <div>
                                <p className="text-xs font-mono text-slate-400 mt-0.5 uppercase">{project.projectId}</p>


                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-1">
                            <span className="inline-flex max-w-[200px] rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold uppercase text-slate-200 whitespace-nowrap">
                              {getInspectionType(project)}
                            </span>
                          </td>
                          <td className="px-3 py-1">
                            <div className="flex items-center gap-2">
                              <Users size={14} className="text-slate-600" />
                              <div>
                                <p className="text-xs font-semibold text-slate-300 uppercase">{project.clientName || project.client || "N/A"}</p>

                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-1">
                            <div className="flex items-center gap-2">

                              <div>
                                <p className="text-xs font-semibold text-slate-300 uppercase">{project.locationName || project.location || "N/A"}</p>

                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-1">
                            <div className={`inline-flex items-center whitespace-nowrap gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold uppercase tracking-wide ${statusBadgeTheme.wrapper}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${statusBadgeTheme.dot}`}></span>
                              {operationalStatus}
                            </div>
                          </td>
                          <td className="px-3 py-1">
                            <div className="text-xs whitespace-nowrap font-medium text-slate-300">
                              {inspectionBy}
                            </div>
                          </td>
                          <td className="px-3 py-1">
                            <div className="text-xs whitespace-nowrap font-medium text-slate-300">
                              {project.reportViewMode ? project.reportViewMode : getReportViewCode(project)}
                            </div>
                          </td>
                          <td className="px-3 py-1 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedProjectDetails(project)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-sky-500/50 hover:text-sky-300"
                                title="View Project Details"
                                aria-label={`View details for ${project.projectName || project.projectId || "project"}`}
                              >
                                <Eye size={14} />
                                Details
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditLocked) return;
                                  navigate(`/viewprojects/project-edit/${project.projectId || project.id}`, { state: { editMode: true, project } });
                                }}
                                disabled={isEditLocked}
                                className={`p-2.5 border rounded-xl shadow-inner transition-all ${
                                  isEditLocked
                                    ? "bg-slate-900 border-slate-800 text-slate-700 cursor-not-allowed opacity-60"
                                    : "bg-slate-950 border-slate-800 text-slate-500 hover:text-blue-500 hover:border-blue-500/50"
                                }`}
                                title={isEditLocked ? editLockMessage : "Edit Project"}
                                aria-label={isEditLocked ? editLockMessage : `Edit ${project.projectName || "project"}`}
                              >
                                <Edit3 size={14} />
                              </button>
                                   
                              <button 
                                onClick={() => navigate(`/admin/project/${project.id}`)}
                                className="ml-2 p-2.5 bg-orange-600 border border-orange-500/20 text-white hover:bg-orange-700 transition-all rounded-xl shadow-lg shadow-orange-900/20"
                                title="Template Preview"
                              >
                                <ArrowUpRight size={14} />
                              </button>
                              <button 
                                onClick={() => navigate("/admin/external-feedback")}
                                className="p-2.5 bg-slate-950 border border-slate-800 text-slate-500 hover:text-red-500 hover:border-red-500/50 transition-all rounded-xl shadow-inner"
                                title="Client Feedback"
                                aria-label="Client Feedback"
                              >
                                <ShieldAlert size={14} />
                              </button> 
                            </div>
                          </td>
                        </tr>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-slate-800 bg-slate-950/40">
          <div className="flex items-center gap-4">
            <div className="text-xs text-slate-400">
              Showing{" "}
              <span className="font-semibold text-white">
                {filteredProjects.length === 0 ? 0 : startIndex + 1}
              </span>{" "}
              to{" "}
              <span className="font-semibold text-white">
                {Math.min(startIndex + itemsPerPage, filteredProjects.length)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-white">
                {filteredProjects.length}
              </span>{" "}
              projects
            </div>
            <div className="hidden sm:flex items-center gap-2 pl-4 border-l border-slate-800">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Real-time sync active</span>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={validCurrentPage === 1}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-800 bg-slate-950 text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <ChevronLeft size={14} />
                Previous
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                  if (
                    page === 1 ||
                    page === totalPages ||
                    (page >= validCurrentPage - 1 && page <= validCurrentPage + 1)
                  ) {
                    return (
                      <button
                        key={page}
                        type="button"
                        onClick={() => setCurrentPage(page)}
                        className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                          validCurrentPage === page
                            ? "bg-orange-600 text-white shadow-lg shadow-orange-900/30"
                            : "border border-slate-800 bg-slate-950 text-slate-400 hover:text-white hover:border-slate-700"
                        }`}
                      >
                        {page}
                      </button>
                    );
                  }
                  if (page === validCurrentPage - 2 || page === validCurrentPage + 2) {
                    return (
                      <span key={page} className="px-1 text-slate-600 text-xs">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                disabled={validCurrentPage === totalPages}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-800 bg-slate-950 text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      </ControlCenterTableShell>
      {selectedProjectDetails && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedProjectDetails(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-details-title"
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/50"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 p-3 text-orange-400">
                  <Briefcase size={18} />
                </div>
                <div className="min-w-0">
                  <h2 id="project-details-title" className="truncate text-lg font-bold text-white">
                    {selectedProjectDetails.projectName || "Project Details"}
                  </h2>
                  <p className="mt-1 text-xs font-mono uppercase tracking-wide text-slate-400">
                    {selectedProjectDetails.projectId || selectedProjectDetails.id || "No project ID"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProjectDetails(null)}
                className="rounded-lg border border-slate-700 p-2 text-slate-400 transition hover:border-slate-500 hover:text-white"
                aria-label="Close project details"
              >
                <X size={18} />
              </button>
            </header>

            <div className="overflow-y-auto p-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { label: "Inspection Type", value: getInspectionType(selectedProjectDetails) },
                  { label: "Report View", value: getReportViewCode(selectedProjectDetails) },
                  { label: "Client", value: selectedProjectDetails.clientName || selectedProjectDetails.client || "N/A" },
                  { label: "Facility Location", value: selectedProjectDetails.locationName || selectedProjectDetails.location || "N/A" },
                  { label: "Operational Status", value: getOperationalStatus(selectedProjectDetails) },
                  { label: "Inspection Start", value: formatDateTime(getProjectStartDate(selectedProjectDetails)) },
                  { label: "Inspection End", value: formatDateTime(getProjectEndDate(selectedProjectDetails)) },
                  { label: "Inspection By", value: getInspectionBy(selectedProjectDetails) },
                  { label: "Decision Date", value: formatDateTime(getDecisionAt(selectedProjectDetails)) },
                  { label: "Decision By", value: getDecisionBy(selectedProjectDetails) },
                  { label: "Client ID", value: selectedProjectDetails.clientId || selectedProjectDetails.client || "N/A" },
                  { label: "Location ID", value: selectedProjectDetails.locationId || "N/A" },
                  { label: "Manager ID", value: selectedProjectDetails.managerId || "N/A" },
                  { label: "Admin ID", value: selectedProjectDetails.adminId || "N/A" },
                  { label: "External Reviewer ID", value: selectedProjectDetails.externalReviewerId || "N/A" },
                  { label: "External Reviewer Name", value: selectedProjectDetails.externalReviewerName || "N/A" },
                  { label: "Admin Name", value: selectedProjectDetails.adminName || "N/A" },
                  { label: "External Reviewer Name 2", value: selectedProjectDetails.externalReviewerName2 || "N/A" },
                  { label: "External Reviewer Name 3", value: selectedProjectDetails.externalReviewerName3 || "N/A" },
                  { label: "External Reviewer Name 4", value: selectedProjectDetails.externalReviewerName4 || "N/A" },
                  { label: "External Reviewer Name 5", value: selectedProjectDetails.externalReviewerName5 || "N/A" },
                  { label: "External Reviewer Name 6", value: selectedProjectDetails.externalReviewerName6 || "N/A" },
                  { label: "External Reviewer Name 7", value: selectedProjectDetails.externalReviewerName7 || "N/A" },
                  { label: "External Reviewer Name 8", value: selectedProjectDetails.externalReviewerName8 || "N/A" },
                  { label: "Inspector ID", value: selectedProjectDetails.inspectorId || "N/A" },
                  { label: "Inspector Name", value: selectedProjectDetails.inspectorName || "N/A" },
                  { label: "Manager Name", value: selectedProjectDetails.managerName || "N/A" },
                  { label: "Supervisor ID", value: selectedProjectDetails.supervisorId || "N/A" },
                  { label: "Supervisor Name", value: selectedProjectDetails.supervisorName || "N/A" }
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{item.label}</p>
                    <p className="mt-2 break-words text-sm font-medium text-slate-200">{item.value}</p>
                  </div>
                ))}
              </div>

              <section className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-5">
                <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">
                  Report Return Observation
                </h3>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-100">
                  {reportReturnObservation}
                </p>
              </section>
            </div>

            <footer className="flex justify-end border-t border-slate-800 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedProjectDetails(null)}
                className="rounded-lg bg-orange-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-white transition hover:bg-orange-700"
              >
                Close
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
};

export default ProjectList;
