import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  updateDoc,
  serverTimestamp,
  onSnapshot,
} from "firebase/firestore";
import { ArrowUpRight, FileText } from "lucide-react";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { db } from "../../Auth/firebase";
import { useAuth } from "../../Auth/AuthContext";
import ExternalNavbar from "./ExternalNavbar";
import ExternalSideBar from "./ExternalSideBar";
import ControlCenterTableShell from "../../Common/ControlCenterTableShell";
import ProjectPreview from "../AdminFiles/ProjectManagement/ProjectPreview";
import { getToastErrorMessage } from "../../../utils/toast";
import { matchesExternalReviewerProject } from "../../../utils/externalReviewerAccess";

const ReportReviewChecklist = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [loadingProjects, setLoadingProjects] = useState(true);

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

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) || null,
    [projects, selectedProjectId],
  );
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
      <div className="space-y-6 p-2 lg:p-3">
        <div className="rounded-[1.8rem] border border-slate-800 bg-[#0a1122] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div className="space-y-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-500">
                Report
              </p>
              <label className="block space-y-2">
                <span className="text-sm font-semibold text-white">Select report</span>
                <select
                  value={selectedProjectId}
                  onChange={(event) => setSelectedProjectId(event.target.value)}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-orange-500"
                >
                  <option value="">Select a report</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.projectName || project.projectId || project.id}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button
              onClick={handleViewReport}
              disabled={!selectedProjectId}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-5 py-3 text-sm font-bold text-white transition hover:border-orange-500/50 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ArrowUpRight size={16} />
              Open Full Report
            </button>
          </div>
        </div>

        <section className="rounded-[1.8rem] border border-slate-800 bg-[#0a1122] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]">
          <div className="mb-4 flex items-center gap-3 px-2 pt-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950 text-orange-500">
              <FileText size={18} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-500">Report View</p>
              <h2 className="mt-2 text-2xl font-black text-white">
                {selectedProject?.projectName || selectedProject?.projectId || "Select a report"}
              </h2>
            </div>
          </div>
          <div className="max-h-[calc(100vh-250px)] overflow-y-auto rounded-[1.5rem] border border-slate-800 bg-slate-950/60">
            {selectedProject ? (
              <ProjectPreview projectId={selectedProject.id} hideControls />
            ) : (
              <div className="flex min-h-[420px] items-center justify-center p-6 text-center text-sm text-slate-400">
                Select a report to preview it here.
              </div>
            )}
          </div>
        </section>
      </div>
    </ControlCenterTableShell>
  );
};

export default ReportReviewChecklist;
