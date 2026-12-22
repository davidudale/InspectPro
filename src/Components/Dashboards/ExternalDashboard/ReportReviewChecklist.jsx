import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  collection,
  doc,
  updateDoc,
  serverTimestamp,
  onSnapshot,
  setDoc,
} from "firebase/firestore";
import { ArrowLeft, ArrowUpRight, FileText } from "lucide-react";
import { toast } from "react-toastify";
import { useLocation, useNavigate } from "react-router-dom";
import { db } from "../../Auth/firebase";
import { useAuth } from "../../Auth/AuthContext";
import ExternalNavbar from "./ExternalNavbar";
import ExternalSideBar from "./ExternalSideBar";
import ControlCenterTableShell from "../../Common/ControlCenterTableShell";
import ProjectPreview from "../AdminFiles/ProjectManagement/ProjectPreview";
import { getToastErrorMessage } from "../../../utils/toast";
import { matchesExternalReviewerProject } from "../../../utils/externalReviewerAccess";

const PEC_TOC_SECTIONS = [
  "Cover Sheet",
  "Executive Summary",
  "P&ID Drawing",
  "ISO Drawings",
  "General Information",
  "Equipment Calibration Certificate",
  "Inspector Certificate",
  "Anomaly Guide Summary",
  "Summary",
  "Scan Summary",
  "Piping Checklist",
  "Anomaly Report",
  "Scan Plan",
  "Scan Data",
  "Photographic Report",
  "Signature",
];

const AUT_TOC_SECTIONS = [
  "Cover Sheet",
  "Anomaly Damage Class Description",
  "Executive Summary",
  "Summary",
  "General Information",
  "P&ID",
  "General Drawing",
  "AUT Scan Summary",
  "AUT Scan Summary - Scan Details (Per Zone)",
  "UTM Summary - UTM Express Summary",
  "FVI Inspection Findings - Anomaly Summary & Description",
  "FVI Inspection Findings - Anomaly Report",
  "AUT Scan Plan View",
  "FVI Inspection Findings - Checklist",
  "General Drawing Plan",
  "UTM Grid Plan View",
  "Scan Image",
  "UTM Grid Test Report",
  "UTM Summary",
  "General Photos",
];

const VISUAL_TOC_SECTIONS = [
  "Introduction",
  "Executive Summary",
  "Inspection Findings",
  "Schematics of Anomaly",
  "Pipe Supports",
  "Special Considerations",
  "P&ID of Anomaly",
  "Photographic Detail",
  "Approvals",
];

const UT_TOC_SECTIONS = [
  "Introduction",
  "Executive Summary",
  "Inspection Findings",
  "UTM Readings",
  "Schematics of Anomaly",
  "P&ID of Anomaly",
  "Schematic of Inspected Equipment/Piping/Structure",
  "Photographic Details",
];

const INTEGRITY_TOC_SECTIONS = [
  "Introduction",
  "Schematic Diagram for Item Identification",
  "Summary of Findings",
  "Inspection Finding Overview",
  "Photographic Detail",
  "UTM Readings and Observation",
  "UT Equipment Calibration Certificate",
  "Operators Certificate",
];

const DETAILED_TOC_SECTIONS = [
  "Introduction",
  "Summary of Findings",
  "AUT Corrosion Mapping Inspection",
  "Photographic Details",
  "Signature",
];

const getReportTocSections = (project) => {
  const general = project?.report?.general || {};
  const technique = String(
    project?.selectedTechnique ||
      project?.reportTemplate ||
      project?.inspectionTypeName ||
      project?.inspectionTypeCode ||
      general.selectedTechnique ||
      general.inspectionTypeName ||
      project?.report?.type ||
      "",
  ).toLowerCase();

  let sections = VISUAL_TOC_SECTIONS;
  if (technique.includes("aut") || technique.includes("corrosion mapping")) {
    sections = AUT_TOC_SECTIONS;
  } else if (technique.includes("integrity")) {
    sections = INTEGRITY_TOC_SECTIONS;
  } else if (technique.includes("detailed")) {
    sections = DETAILED_TOC_SECTIONS;
  } else if (technique.includes("ut") || technique.includes("ultrasonic")) {
    sections = UT_TOC_SECTIONS;
  } else if (technique.includes("pec") || technique.includes("eddy current")) {
    sections = PEC_TOC_SECTIONS;
  } else if (technique.includes("visual") || technique.includes("radiography")) {
    sections = VISUAL_TOC_SECTIONS;
  }

  const customSections = Array.isArray(project?.report?.customSections)
    ? project.report.customSections
        .map((section) => String(section?.title || "").trim())
        .filter(Boolean)
  : [];
  const sectionNames = [...sections];
  if (technique.includes("pec")) {
    const signatureIndex = sectionNames.indexOf("Signature");
    sectionNames.splice(signatureIndex < 0 ? sectionNames.length : signatureIndex, 0, ...customSections);
  } else if (customSections.length) {
    sectionNames.splice(Math.max(0, sectionNames.length - 1), 0, ...customSections);
  }

  return sectionNames.map((title, index) => ({
    id: `toc-${index + 1}`,
    title,
  }));
};

const ReportReviewChecklist = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(
    () => String(location.state?.selectedProjectId || ""),
  );
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [checklistEntries, setChecklistEntries] = useState({});
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [isSavingChecklist, setIsSavingChecklist] = useState(false);
  const [isChecklistConfirmed, setIsChecklistConfirmed] = useState(false);
  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) || null,
    [projects, selectedProjectId],
  );

  useEffect(() => {
    const passedProjectId = String(location.state?.selectedProjectId || "");
    if (passedProjectId) setSelectedProjectId(passedProjectId);
  }, [location.key, location.state?.selectedProjectId]);

  useEffect(() => {
    if (!selectedProject) return undefined;

    const previousBodyZoom = document.body.style.zoom;
    document.body.style.zoom = "1";
    return () => {
      document.body.style.zoom = previousBodyZoom;
    };
  }, [selectedProject?.id]);

  useEffect(() => {
    if (!user?.uid) {
      setProjects([]);
      setLoadingProjects(false);
      return undefined;
    }

    const unsubscribe = onSnapshot(collection(db, "projects"), (snapshot) => {
      const nextProjects = snapshot.docs.map((projectDoc) => ({
        id: projectDoc.id,
        ...projectDoc.data(),
      }))
      .filter((project) => matchesExternalReviewerProject(project, user))
      .filter(
        (project) =>
          String(project.status || "").trim().toLowerCase() === "client review in progress",
      );
      setProjects(nextProjects);
      setLoadingProjects(false);
    });

    return () => unsubscribe();
  }, [user?.uid]);

  const tocSections = useMemo(
    () => getReportTocSections(selectedProject),
    [selectedProject],
  );

  useEffect(() => {
    if (!selectedProject?.id || !user?.uid) {
      setChecklistEntries({});
      setIsChecklistConfirmed(false);
      setChecklistLoading(false);
      return undefined;
    }

    setChecklistLoading(true);
    const checklistRef = doc(
      db,
      "project_verification_reviews",
      selectedProject.id,
      "reviewers",
      user.uid,
    );
    const unsubscribe = onSnapshot(
      checklistRef,
      (snapshot) => {
        const checklist = snapshot.exists() ? snapshot.data() : {};
        const savedSections = checklist.sections || {};
        const nextChecklistEntries = Object.fromEntries(
          tocSections.map((section) => {
            const savedEntry = savedSections[section.id] || {};
            const savedResult = String(savedEntry.result || "").toLowerCase();
            const legacyStatus = String(savedEntry.status || "").toLowerCase();
            const result = ["ok", "not ok", "na"].includes(savedResult)
              ? savedResult === "not ok" ? "Not OK" : savedResult.toUpperCase()
              : ["accepted", "approved", "completed"].includes(legacyStatus)
                ? "OK"
                : legacyStatus === "rejected"
                  ? "Not OK"
                  : legacyStatus === "n/a"
                    ? "NA"
                : "";
            return [section.id, { result, remarks: savedEntry.remarks || "" }];
          }),
        );
        setChecklistEntries(nextChecklistEntries);
        const savedVerificationStatus = String(checklist.tocVerification?.status || "").toLowerCase();
        setIsChecklistConfirmed(
          savedVerificationStatus === "confirmed" &&
            tocSections.length > 0 &&
            tocSections.every((section) => nextChecklistEntries[section.id]?.result),
        );
        setChecklistLoading(false);
      },
      (error) => {
        console.error("Failed to load report verification checklist:", error);
        setChecklistLoading(false);
      },
    );

    return () => unsubscribe();
  }, [selectedProject?.id, user?.uid, tocSections]);

  const saveChecklistSection = async (sectionId, entry) => {
    if (!selectedProject?.id || !user?.uid) return;

    const previousEntries = checklistEntries;
    const wasConfirmed = isChecklistConfirmed;
    const nextEntries = { ...checklistEntries, [sectionId]: entry };
    const resultStatus = entry.result === "Not OK"
      ? "Rejected"
      : entry.result === "NA"
        ? "N/A"
        : entry.result === "OK"
          ? "Accepted"
          : "Pending";
    setChecklistEntries(nextEntries);
    setIsChecklistConfirmed(false);
    setIsSavingChecklist(true);

    try {
      await setDoc(
        doc(db, "project_verification_reviews", selectedProject.id, "reviewers", user.uid),
        {
          projectDocId: selectedProject.id,
          projectId: selectedProject.projectId || "",
          externalReviewerId: user.uid,
          externalReviewerName:
            user.fullName || user.name || user.displayName || user.email || "External Reviewer",
          summary: { status: "Ongoing", observation: "" },
          tocVerification: {
            status: "In Progress",
            updatedAt: serverTimestamp(),
          },
          sections: {
            [sectionId]: {
              status: resultStatus,
              result: entry.result || "",
              remarks: entry.remarks || "",
              observation: entry.remarks || "",
              updatedAt: serverTimestamp(),
            },
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      setChecklistEntries(previousEntries);
      setIsChecklistConfirmed(wasConfirmed);
      toast.error(getToastErrorMessage(error, "Unable to save checklist progress."));
    } finally {
      setIsSavingChecklist(false);
    }
  };

  const handleConfirmVerification = async () => {
    if (!tocSections.length || !tocSections.every((section) => checklistEntries[section.id]?.result)) {
      toast.error("Select OK, Not OK, or NA for every table of contents item before confirming.");
      return;
    }
    if (!selectedProject?.id || !user?.uid) return;

    setIsSavingChecklist(true);
    try {
      await setDoc(
        doc(db, "project_verification_reviews", selectedProject.id, "reviewers", user.uid),
        {
          projectDocId: selectedProject.id,
          projectId: selectedProject.projectId || "",
          externalReviewerId: user.uid,
          externalReviewerName:
            user.fullName || user.name || user.displayName || user.email || "External Reviewer",
          summary: {
            status: "Accepted",
            observation: "Verification checklist completed and confirmed.",
          },
          tocVerification: {
            status: "Confirmed",
            observation: "Verified against the report table of contents.",
            confirmedAt: serverTimestamp(),
          },
          sections: Object.fromEntries(
            tocSections.map((section) => {
              const entry = checklistEntries[section.id] || {};
              const status = entry.result === "Not OK"
                ? "Rejected"
                : entry.result === "NA"
                  ? "N/A"
                  : "Accepted";
              return [section.id, {
                status,
                result: entry.result,
                remarks: entry.remarks || "",
                observation: entry.remarks || "",
                updatedAt: serverTimestamp(),
              }];
            }),
          ),
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setIsChecklistConfirmed(true);
      toast.success("Report verification checklist confirmed.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to confirm report verification."));
    } finally {
      setIsSavingChecklist(false);
    }
  };
  const handleViewReport = async () => {
    if (!selectedProject?.id) {
      toast.error("Select a report before opening it.");
      return;
    }

    try {
      await updateDoc(doc(db, "projects", selectedProject.id), {
        status: "Client Review In Progress",
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to update the project status."));
      return;
    }

    navigate(`/admin/project/${selectedProject.id}`);
  };
  const completedTocCount = tocSections.filter((section) => checklistEntries[section.id]?.result).length;
  const allTocSectionsAnswered =
    tocSections.length > 0 && completedTocCount === tocSections.length;

  return (
    <ControlCenterTableShell
      navbar={<ExternalNavbar />}
      sidebar={<ExternalSideBar />}
      title="Report Review"
      subtitle="Select an assigned report to view it or open the full report."
      icon={<FileText size={18} />}
      loading={loadingProjects}
      hasData
    >
      {selectedProject ? createPortal(
        <div className="fixed inset-0 z-[100] flex h-[100dvh] flex-col bg-slate-950">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-slate-950 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedProjectId("")}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-orange-500/60 hover:text-white"
              >
                <ArrowLeft size={15} />
                Back to reports
              </button>
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-slate-500">Verifying Report</p>
                <h2 className="truncate text-sm font-bold text-white sm:text-base">
                  {selectedProject.projectName || selectedProject.projectId || selectedProject.id}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={handleViewReport}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-orange-700 sm:px-4"
            >
              <ArrowUpRight size={15} />
              Open Full Report
            </button>
          </header>
          <div className="grid h-full min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:grid-cols-[350px_minmax(0,1fr)] lg:grid-rows-1">
            <aside className="flex h-full z-100 min-h-0 min-w-[30vw] flex-col border-b border-slate-800 bg-[#080e1c] lg:border-b-0 lg:border-r">
              <div className="shrink-0 border-b border-slate-800 px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-orange-400">
                      Verification Checklist
                    </p>
                    <h3 className="mt-1 text-sm font-bold text-white">Table of Contents</h3>
                  </div>
                  <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-bold text-slate-300">
                    {completedTocCount}/{tocSections.length}
                  </span>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-orange-500 transition-all"
                    style={{ width: `${tocSections.length ? (completedTocCount / tocSections.length) * 100 : 0}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] leading-5 text-slate-400">
                  Verify each table of contents item and record OK, Not OK, or NA with remarks as needed.
                </p>
              </div>

              <div className="min-h-0 flex-1 overflow-auto p-3">
                {checklistLoading ? (
                  <p className="py-6 text-center text-xs text-slate-400">Loading saved checklist…</p>
                ) : (
                  <table className="w-full min-w-[100px] border-collapse text-left text-[11px] text-slate-200">
                    <thead className=" top-0 z-10 bg-slate-800 text-[10px] uppercase tracking-wide text-slate-100">
                      <tr>
                        <th className="border border-slate-700 px-2 py-2 text-center">SN</th>
                        <th className="border border-slate-700 px-2 py-2">Verification Item</th>
                        <th className="border border-slate-700 px-2 py-2 text-center">OK</th>
                        <th className="border border-slate-700 px-2 py-2 text-center">Not OK</th>
                        <th className="border border-slate-700 px-2 py-2 text-center">NA</th>
                        <th className="border border-slate-700 px-2 py-2">Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tocSections.map((section, index) => {
                        const entry = checklistEntries[section.id] || { result: "", remarks: "" };
                        return (
                          <tr key={section.id} className="odd:bg-slate-950 even:bg-slate-900/70">
                            <td className="border border-slate-800 px-2 py-2 text-center text-slate-400">{index + 1}</td>
                            <td className="border border-slate-800 px-2 py-2">{section.title}</td>
                            {["OK", "Not OK", "NA"].map((result) => (
                              <td key={result} className="border border-slate-800 px-2 py-2 text-center">
                                <input
                                  type="radio"
                                  name={`verification-${section.id}`}
                                  value={result}
                                  checked={entry.result === result}
                                  disabled={checklistLoading}
                                  onChange={() => saveChecklistSection(section.id, { ...entry, result })}
                                  className="h-4 w-4 accent-orange-500"
                                  aria-label={`${result} — ${section.title}`}
                                />
                              </td>
                            ))}
                            <td className="border border-slate-800 p-1">
                              <textarea
                                rows={2}
                                value={entry.remarks || ""}
                                disabled={checklistLoading || isSavingChecklist}
                                onChange={(event) => setChecklistEntries((previous) => ({
                                  ...previous,
                                  [section.id]: {
                                    ...(previous[section.id] || entry),
                                    remarks: event.target.value,
                                  },
                                }))}
                                onBlur={(event) => saveChecklistSection(section.id, {
                                  ...entry,
                                  remarks: event.currentTarget.value,
                                })}
                                placeholder="Add remarks"
                                aria-label={`Remarks for ${section.title}`}
                                className="w-full min-w-32 resize-y rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100 outline-none focus:border-orange-500"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="shrink-0 border-t border-slate-800 p-3">
                <button
                  type="button"
                  onClick={handleConfirmVerification}
                  disabled={!allTocSectionsAnswered || checklistLoading || isSavingChecklist}
                  className={`w-full rounded-xl px-4 py-3 text-xs font-bold uppercase tracking-wide transition ${
                    isChecklistConfirmed
                      ? "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "bg-orange-600 text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  }`}
                >
                  {isSavingChecklist
                    ? "Saving Verification…"
                    : isChecklistConfirmed
                      ? "Verification Confirmed"
                      : "Confirm Verification"}
                </button>
                <p className="mt-2 text-center text-[10px] text-slate-500">
                  Confirmation records this reviewer’s completed report review.
                </p>
              </div>
            </aside>

            <div className="h-full min-h-0 min-w-0 overflow-auto bg-slate-900">
              <ProjectPreview projectId={selectedProject.id} hideControls />
            </div>
          </div>
        </div>,
        document.body,
      ) : (
        <div className="space-y-2 p-2 items-center justify-center text-center text-slate-400">
          <label className="flex flex-col items-center gap-8">
            <span className="block text-xs font-semibold capitalize text-white">Select report to verify</span>
            <select
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              className="block w-fit max-w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-white outline-none transition focus:border-orange-500"
            >
              <option value="">Select a Report</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.projectName || project.projectId || project.id}
                </option>
              ))}
            </select>
          </label>

        </div>
      )}
    </ControlCenterTableShell>
  );
};

export default ReportReviewChecklist;
