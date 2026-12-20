import React, { useState, useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { db } from "../../Auth/firebase";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { ChevronLeft, Activity, ShieldCheck, CheckCircle, RotateCcw } from "lucide-react";
import AdminNavbar from "../AdminNavbar";
import AdminSidebar from "../AdminSidebar";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../utils/toast";
import { useAuth } from "../../Auth/AuthContext";
import SupervisorNavbar from "./SupervisorNavbar";
import SupervisorSidebar from "./SupervisorSidebar";
import ReportDownloadView from "../ManagerFile/ReportDownloadView";
import { getExternalFeedbackSummary } from "../../../utils/externalFeedbackSummary";

const ReviewForConfirmation = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { id } = useParams();

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isReturning, setIsReturning] = useState(false);
  const [isSavingReport, setIsSavingReport] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [projectDetails, setProjectDetails] = useState(null);
  const [resolvedProjectDocId, setResolvedProjectDocId] = useState("");
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnFeedback, setReturnFeedback] = useState("");

  const targetProjectId =
    id ||
    location.state?.preFill?.id ||
    location.state?.preFill?.projectId ||
    reportData?.general?.projectId ||
    "";

  const getTechniqueType = () => {
    const normalize = (value) =>
      String(value || "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

    const candidates = [
      location.state?.preFill?.selectedTechnique,
      location.state?.preFill?.reportTemplate,
      reportData?.general?.selectedTechnique,
      reportData?.general?.inspectionTypeName,
      reportData?.general?.inspectionType,
      reportData?.general?.inspectionTypeCode,
      reportData?.technique,
      reportData?.type,
      location.state?.preFill?.inspectionTypeName,
      location.state?.preFill?.inspectionType,
      location.state?.preFill?.inspectionTypeCode,
    ]
      .map(normalize)
      .filter(Boolean);

    const techniqueMap = {
      integrity: [
        "pressure vessel",
        "integrity",
        "integrity check",
        "integrity check report",
      ],
      detailed: ["detailed", "detailed report", "detailed inspection report"],
      utm: ["utm", "ultrasonic thickness measurement"],
      ut: [
        "ut",
        "utreport",
        "ut report",
        "manual ut",
        "ultrasonic test",
        "ultrasonic test report",
      ],
      aut: ["aut", "corrosion mapping"],
      mut: ["mut", "manual ut report"],
      pec: ["pec", "pulsed eddy current", "pulsed eddy current (pec)"],
      visual: [
        "visual",
        "vt",
        "visual testing",
        "visual testing (vt)",
        "radiography",
        "rt",
        "x-ray",
      ],
    };

    const matchedEntry = candidates
      .map((candidate) => [
        candidate,
        Object.entries(techniqueMap).find(([, labels]) =>
          labels.some((label) =>
            label.length <= 2
              ? candidate === label || candidate.startsWith(`${label} `)
              : candidate.includes(label),
          ),
        )?.[0],
      ])
      .find(([, technique]) => technique);

    return matchedEntry?.[1] || "visual";
  };

  const resolveEditRoute = () => {
    const techniqueType = getTechniqueType();
    const isAdminPath = user?.role === "Admin" || user?.role === "Manager";
    const base = isAdminPath ? "/admin/reports" : "/inspector";

    if (techniqueType === "integrity") return isAdminPath ? `${base}/integrity` : `${base}/integrity-check`;
    if (techniqueType === "detailed") return isAdminPath ? `${base}/detailed` : `${base}/Detailed-report`;
    if (techniqueType === "ut") return `${base}/utreport`;
    if (techniqueType === "utm") return isAdminPath ? `${base}/utm` : `${base}/utmreport`;
    if (techniqueType === "aut") return `${base}/aut-report`;
    if (techniqueType === "mut") return isAdminPath ? `${base}/mut` : `${base}/mut-report`;
    if (techniqueType === "pec") return isAdminPath ? `${base}/pulsed` : `${base}/PecReport`;
    return isAdminPath ? `${base}/visual` : `${base}/visual-report`;
  };

  const handleModifyReport = () => {
    const editRoute = resolveEditRoute();
    const techniqueCandidates = [
      reportData?.type,
      reportData?.general?.inspectionTypeName,
      reportData?.general?.inspectionType,
      reportData?.general?.selectedTechnique,
      reportData?.technique,
      location.state?.preFill?.inspectionTypeName,
      location.state?.preFill?.inspectionType,
      location.state?.preFill?.reportTemplate,
      location.state?.preFill?.selectedTechnique,
    ].filter(Boolean);
    const preFill = {
      ...(location.state?.preFill || {}),
      id: resolvedProjectDocId || targetProjectId,
      projectId:
        location.state?.preFill?.projectId ||
        reportData?.general?.projectId ||
        targetProjectId,
      reportId: reportData?.reportId || reportData?.general?.reportId || "",
    };

    console.log("ReviewForConfirmation Open Form View", {
      techniqueType: getTechniqueType(),
      editRoute,
      techniqueCandidates,
      reportType: reportData?.type || "",
    });

    navigate(editRoute, { state: { preFill } });
  };

  const handleSaveReport = async () => {
    if (!targetProjectId) {
      return toast.error("Project reference is missing.");
    }
    if (!reportData) {
      return toast.error("No report data to save.");
    }

    setIsSavingReport(true);
    try {
      let projectDocId = resolvedProjectDocId || targetProjectId;
      let projectRef = doc(db, "projects", projectDocId);
      let projectSnap = await getDoc(projectRef);

      if (!projectSnap.exists() && targetProjectId) {
        const projectByBusinessIdQ = query(
          collection(db, "projects"),
          where("projectId", "==", targetProjectId),
          limit(1),
        );
        const projectByBusinessIdSnap = await getDocs(projectByBusinessIdQ);
        if (!projectByBusinessIdSnap.empty) {
          projectDocId = projectByBusinessIdSnap.docs[0].id;
          projectRef = doc(db, "projects", projectDocId);
          projectSnap = await getDoc(projectRef);
          setResolvedProjectDocId(projectDocId);
        }
      }

      if (!projectSnap.exists()) {
        throw new Error("Project record not found.");
      }

      await updateDoc(projectRef, {
        report: reportData,
        updatedAt: serverTimestamp(),
      });

      toast.success("Report saved.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to save the report."));
    } finally {
      setIsSavingReport(false);
    }
  };

  useEffect(() => {
    const fetchFullReport = async () => {
      setLoading(true);
      try {
        if (!targetProjectId) {
          toast.error("Manifest ID is missing.");
          return;
        }

        let resolvedDocId = "";
        let projectData = null;

        const directSnap = await getDoc(doc(db, "projects", targetProjectId));
        if (directSnap.exists()) {
          projectData = directSnap.data();
          resolvedDocId = directSnap.id;
        }

        if (!projectData && targetProjectId) {
          const projectByBusinessIdQ = query(
            collection(db, "projects"),
            where("projectId", "==", targetProjectId),
            limit(1),
          );
          const projectByBusinessIdSnap = await getDocs(projectByBusinessIdQ);
          if (!projectByBusinessIdSnap.empty) {
            const pDoc = projectByBusinessIdSnap.docs[0];
            projectData = pDoc.data();
            resolvedDocId = pDoc.id;
          }
        }

        if (resolvedDocId) setResolvedProjectDocId(resolvedDocId);

        if (projectData?.report) {
          setReportData(projectData.report);
          setProjectDetails({
            id: resolvedDocId || targetProjectId,
            ...projectData,
          });
        } else {
          toast.warn("No inspection data found.");
          if (location.state?.preFill) {
            setReportData(location.state.preFill);
            setProjectDetails(location.state.preFill);
          }
        }
      } catch (err) {
        console.error("Fetch Error:", err);
        toast.error("Unable to load the inspection record.");
      } finally {
        setLoading(false);
      }
    };

    fetchFullReport();
  }, [targetProjectId, location.state]);

  const handleConfirmProject = async () => {
    if (!targetProjectId) {
      return toast.error("Project reference is missing.");
    }

    setIsSaving(true);
    try {
      let projectDocId = resolvedProjectDocId || targetProjectId;
      let projectRef = doc(db, "projects", projectDocId);
      let projectSnap = await getDoc(projectRef);

      if (!projectSnap.exists() && targetProjectId) {
        const projectByBusinessIdQ = query(
          collection(db, "projects"),
          where("projectId", "==", targetProjectId),
          limit(1),
        );
        const projectByBusinessIdSnap = await getDocs(projectByBusinessIdQ);
        if (!projectByBusinessIdSnap.empty) {
          projectDocId = projectByBusinessIdSnap.docs[0].id;
          projectRef = doc(db, "projects", projectDocId);
          projectSnap = await getDoc(projectRef);
          setResolvedProjectDocId(projectDocId);
        }
      }

      if (!projectSnap.exists()) {
        throw new Error("Project record not found.");
      }
      const projectData = projectSnap.data() || {};
      await updateDoc(projectRef, {
        status: "Pending Engineering Evaluation",
        internalReviewStatus: "Pending",
        internalReviewComment: "",
        internalReviewForwardedAt: serverTimestamp(),
        internalReviewForwardedBy: user?.displayName || user?.name || user?.email || "Lead Inspector",
        internalReviewForwardedById: user?.uid || "",
        confirmedBy: user?.displayName || user?.email || "Lead Inspector",
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      toast.success("Project forwarded to Internal Review.");
      navigate("/ConfirmedInspection");
    } catch (error) {
      console.error("Confirm Error:", error);
      toast.error(getToastErrorMessage(error, "Unable to forward the project."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleReturnReport = async () => {
    const feedback = returnFeedback.trim();

    if (!targetProjectId) {
      return toast.error("Project reference is missing.");
    }
    if (!feedback) {
      return toast.error("Please provide feedback for the inspector.");
    }

    setIsReturning(true);
    try {
      let projectDocId = resolvedProjectDocId || targetProjectId;
      let projectRef = doc(db, "projects", projectDocId);
      let projectSnap = await getDoc(projectRef);

      if (!projectSnap.exists() && targetProjectId) {
        const projectByBusinessIdQ = query(
          collection(db, "projects"),
          where("projectId", "==", targetProjectId),
          limit(1),
        );
        const projectByBusinessIdSnap = await getDocs(projectByBusinessIdQ);
        if (!projectByBusinessIdSnap.empty) {
          projectDocId = projectByBusinessIdSnap.docs[0].id;
          projectRef = doc(db, "projects", projectDocId);
          projectSnap = await getDoc(projectRef);
          setResolvedProjectDocId(projectDocId);
        }
      }

      if (!projectSnap.exists()) {
        throw new Error("Project record not found.");
      }
      const projectData = projectSnap.exists() ? projectSnap.data() : {};
      const assignedInspectorName =
        projectData?.inspectorName ||
        reportData?.general?.inspectorName ||
        location.state?.preFill?.inspectorName ||
        "Inspector";
      const inspectorUserId =
        projectData?.inspectorId ||
        reportData?.general?.inspectorId ||
        location.state?.preFill?.inspectorId ||
        "";
      let inspectorEmail = projectData?.inspectorEmail || "";

      if (!inspectorEmail && inspectorUserId) {
        const inspectorRef = doc(db, "users", inspectorUserId);
        const inspectorSnap = await getDoc(inspectorRef);
        inspectorEmail = inspectorSnap.exists() ? inspectorSnap.data()?.email || "" : "";
      }

      if (!inspectorEmail && !inspectorUserId) {
        throw new Error("Inspector reference not found. Cannot deliver feedback log.");
      }

      await updateDoc(projectRef, {
        status: `Returned for correction - Rpt_With ${assignedInspectorName}`,
        returnNote: feedback,
        returnedBy: user?.displayName || user?.email || "Lead Inspector",
        returnedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, "activity_logs"), {
        message: `Lead Inspector returned report for corrections: ${feedback}`,
        target: projectData?.projectId || targetProjectId,
        userEmail: inspectorEmail || "",
        userId: inspectorUserId || "",
        type: "alert",
        timestamp: serverTimestamp(),
      });

      toast.warning("Report returned to the inspector.");
      setShowReturnModal(false);
      setReturnFeedback("");
      navigate("/SubInspection_view");
    } catch (error) {
      console.error("Return Error:", error);
      toast.error(getToastErrorMessage(error, "Unable to return the report."));
    } finally {
      setIsReturning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Activity className="animate-spin text-orange-500" size={40} />
      </div>
    );
  }

  if (!reportData) return null;

  const externalFeedbackSummary = getExternalFeedbackSummary(projectDetails);
  const externalFeedbackBy = String(projectDetails?.externalFeedbackLatestBy || "").trim();

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      {user?.role === "Admin" ? <AdminNavbar /> : <SupervisorNavbar />}
      <div className="flex flex-1">
        {user?.role === "Admin" ? <AdminSidebar /> : <SupervisorSidebar />}
        <main className="flex-1 ml-16 lg:ml-64 p-4 sm:p-6 lg:p-8 bg-slate-950">
          <div className="max-w-6xl mx-auto">
            <header className="flex justify-between items-center mb-10 bg-slate-900/40 p-6 rounded-3xl border border-slate-800 backdrop-blur-md">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => navigate(-1)}
                  className="p-2 bg-slate-950 border border-slate-800 rounded-lg text-orange-500 hover:bg-orange-600 transition-all shadow-inner"
                >
                  <ChevronLeft size={20} />
                </button>
                <h1 className="text-2xl font-bold uppercase tracking-tighter flex items-center gap-2 text-white">
                  <ShieldCheck className="text-emerald-500" /> Confirm Manifest
                </h1>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowReturnModal(true)}
                  disabled={isSaving || isReturning || isSavingReport}
                  className="bg-blue-900 hover:bg-amber-700 text-white px-8 py-2 rounded-xl text-xs font-bold uppercase shadow-lg active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <RotateCcw size={16} /> {isReturning ? "Returning..." : "Return Report"}
                </button>
                {/*{(user?.role === "External_Reviewer" ||
                  user?.role === "Lead Inspector" ||
                  user?.role === "Manager") && (
                  <button
                    onClick={handleSaveReport}
                    disabled={isSaving || isReturning || isSavingReport}
                    className="bg-blue-700 hover:bg-blue-800 text-white px-8 py-2 rounded-xl text-xs font-bold uppercase shadow-lg active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSavingReport ? "Saving..." : "Save"} 
                  </button>
                )}*/}
                <button
                  onClick={handleModifyReport}
                  disabled={isSaving || isReturning || isSavingReport}
                  className="bg-slate-700 hover:bg-slate-600 text-white px-8 py-2 rounded-xl text-xs font-bold uppercase shadow-lg active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  Open Form View
                </button>
                <button
                  onClick={handleConfirmProject}
                  disabled={isSaving || isReturning || isSavingReport}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-2 rounded-xl text-xs font-bold uppercase shadow-lg active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle size={16} /> {isSaving ? "Syncing..." : "Confirm & Forward"}
                </button>
              </div>
            </header>

            {externalFeedbackSummary ? (
              <section className="mb-6 rounded-3xl border border-rose-500/30 bg-rose-500/10 p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-rose-300">
                  External Rejection Feedback
                </p>
                <p className="mt-3 text-sm leading-7 text-rose-100">{externalFeedbackSummary}</p>
                <p className="mt-3 text-xs uppercase tracking-[0.18em] text-rose-200/80">
                  Latest note from {externalFeedbackBy || "External Reviewer"}
                </p>
              </section>
            ) : null}

            <ReportDownloadView
              projectId={targetProjectId}
              selectedTechnique={
                location.state?.preFill?.selectedTechnique ||
                reportData?.general?.selectedTechnique ||
                reportData?.general?.inspectionTypeName ||
                reportData?.general?.inspectionTypeCode ||
                ""
              }
              hideControls
              embedded
            />
          </div>
        </main>
      </div>

      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Return Report Feedback</h3>
            <p className="mt-1 text-xs text-slate-400 uppercase tracking-wider">
              Note required corrections for the inspector.
            </p>
            <textarea
              value={returnFeedback}
              onChange={(e) => setReturnFeedback(e.target.value)}
              placeholder="State clearly what should be corrected before resubmission..."
              className="mt-4 h-32 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-200 outline-none focus:border-amber-500"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowReturnModal(false);
                  setReturnFeedback("");
                }}
                disabled={isReturning}
                className="rounded-lg border border-slate-600 px-4 py-2 text-xs font-bold uppercase text-slate-300 hover:bg-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReturnReport}
                disabled={isReturning}
                className="rounded-lg bg-amber-600 px-5 py-2 text-xs font-bold uppercase text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isReturning ? "Returning..." : "Submit Return"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReviewForConfirmation;
