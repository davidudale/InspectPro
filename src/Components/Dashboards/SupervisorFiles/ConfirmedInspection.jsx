import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "../../Auth/firebase";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  doc,
  updateDoc, // Import updateDoc to modify existing projects
  where,
  serverTimestamp,
} from "firebase/firestore";
import {
  Briefcase,
  Search,
  MapPin,
  ShieldAlert,
  Activity,
  CheckCircle, // Icon for confirmation
  Send,
} from "lucide-react";

import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../utils/toast";
import { useAuth } from "../../Auth/AuthContext";
import SupervisorNavbar from "./SupervisorNavbar";
import SupervisorSidebar from "./SupervisorSidebar";
import ManagerNavbar from "../ManagerFile/ManagerNavbar";
import ManagerSidebar from "../ManagerFile/ManagerSidebar";
import ControlCenterTableShell from "../../Common/ControlCenterTableShell";
import TableQueryControls from "../../Common/TableQueryControls";
import { groupRowsByOption, TABLE_GROUP_NONE } from "../../../utils/tableGrouping";

const ConfirmedInspections = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [groupBy, setGroupBy] = useState(TABLE_GROUP_NONE);
  const [loading, setLoading] = useState(true);
  const isPassedForwardedStatus = (status = "") =>
    String(status).startsWith("Passed and Forwarded to ") ||
    String(status) === "Pending Engineering Evaluation" ||
    String(status) === "Pending Internal Review";

  useEffect(() => {
    if (!user?.uid) return;

    // Fetch supervisor projects and filter dynamic passed/forwarded status client-side.
    const q = query(
      collection(db, "projects"),
      where("supervisorId", "==", user.uid),
      orderBy("startDate", "desc"),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const projectsData = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setProjects(
          projectsData.filter((project) =>
            isPassedForwardedStatus(project.status),
          ),
        );
        setLoading(false);
      },
      (error) => {
        console.error("Firestore Error:", error);
        // Fallback if index isn't ready
        const fallbackQ = query(
          collection(db, "projects"),
          where("supervisorId", "==", user.uid),
        );
        onSnapshot(fallbackQ, (snap) => {
          const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setProjects(
            data.filter((project) => isPassedForwardedStatus(project.status)),
          );
          setLoading(false);
        });
      },
    );

    return () => unsubscribe();
  }, [user]);

  // --- NEW: Function to update existing project status ---
  const handleConfirmProject = async (projectId, projectName) => {
    const projectRef = doc(db, "projects", projectId);

    try {
      toast.info(`Forwarding ${projectName} to Internal Review...`);

      // This UPDATES the existing project document
      await updateDoc(projectRef, {
        status: "Pending Engineering Evaluation",
        internalReviewStatus: "Pending",
        internalReviewComment: "",
        internalReviewForwardedAt: serverTimestamp(),
        internalReviewForwardedBy: user?.displayName || user?.name || user?.email || "Lead Inspector",
        internalReviewForwardedById: user?.uid || "",
        confirmedBy: user?.displayName || user?.email,
        confirmationDate: serverTimestamp(),
        lastUpdated: serverTimestamp(),
      });

      toast.success("Project forwarded to Internal Review.");
    } catch (error) {
      console.error("Update Error:", error);
      toast.error(getToastErrorMessage(error, "Unable to update the project status."));
    }
  };

  const filteredProjects = useMemo(
    () =>
      projects.filter(
        (project) =>
          (
            project.projectName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            project.clientName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            project.projectId?.toLowerCase().includes(searchTerm.toLowerCase())
          ) &&
          (
            clientFilter === "all" ||
            String(project.clientName || "").toLowerCase() === clientFilter
          ),
      ),
    [projects, searchTerm, clientFilter],
  );

  const groupedProjects = useMemo(
    () =>
      groupRowsByOption(filteredProjects, groupBy, [
        {
          value: "client",
          label: "Client",
          getValue: (project) => project.clientName,
          emptyLabel: "Unassigned Client",
        },
        {
          value: "status",
          label: "Status",
          getValue: (project) => project.status,
          emptyLabel: "Pending",
        },
      ]),
    [filteredProjects, groupBy],
  );

  return (
    <ControlCenterTableShell
      navbar={user?.role === "Manager" ? <ManagerNavbar /> : <SupervisorNavbar />}
      sidebar={user?.role === "Manager" ? <ManagerSidebar /> : <SupervisorSidebar />}
      title="Lead Inspector Confirmed Inspections"
      subtitle="Open finalized supervisor-reviewed reports and trace forwarded work."
      icon={<Activity size={18} />}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Search confirmed inspections..."
      summary={`${filteredProjects.length} Confirmed Item${filteredProjects.length === 1 ? "" : "s"}`}
      loading={loading}
      hasData={filteredProjects.length > 0}
      emptyTitle="No Pending Confirmations"
      emptyDescription="Confirmed and forwarded inspections will appear here after lead review."
      toolbar={
        <TableQueryControls
          filters={[
            {
              key: "client",
              label: "Client Filter",
              value: clientFilter,
              onChange: setClientFilter,
              options: [
                { value: "all", label: "All Clients" },
                ...Array.from(new Set(projects.map((project) => project.clientName).filter(Boolean))).map((client) => ({
                  value: String(client).toLowerCase(),
                  label: client,
                })),
              ],
            },
          ]}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
          groupOptions={[
            { value: TABLE_GROUP_NONE, label: "No Grouping" },
            { value: "client", label: "Client" },
            { value: "status", label: "Status" },
          ]}
        />
      }
    >
      <div className="table-scroll-region max-h-[calc(100vh-22rem)] min-h-[340px] overflow-auto">
        <table className="w-full min-w-[800px] text-left border-collapse">
                    <thead className="sticky top-0 z-20 bg-[#0b1326] shadow-sm shadow-black/50">
                      <tr className="border-b border-slate-800/80 bg-[#0b1326]">
                        <th className="bg-[#0b1326] px-3 py-3 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Project Identity
                        </th>
                        <th className="bg-[#0b1326] px-3 py-3 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Client
                        </th>
                        <th className="bg-[#0b1326] px-3 py-3 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="bg-[#0b1326] px-3 py-3 text-right text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Technical Review
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {groupedProjects.map((group) => (
                        <React.Fragment key={group.key}>
                          {groupBy !== TABLE_GROUP_NONE ? (
                            <tr className="bg-[#08101f]">
                              <td
                                colSpan="4"
                                className="px-3 py-3 text-[10px] font-black uppercase tracking-[0.22em] text-orange-400"
                              >
                                {group.label} ({group.items.length})
                              </td>
                            </tr>
                          ) : null}
                      {group.items.map((project) => (
                        <tr
                          key={project.id}
                          className="group hover:bg-white/5 transition-colors"
                        >
                          <td className="px-3 py-4">
                            <div className="flex items-center gap-4">
                              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-orange-500 shadow-inner">
                                <Briefcase size={18} />
                              </div>
                              <div>
                                <p className="text-sm font-bold text-white uppercase">
                                  {project.projectName}
                                </p>
                                <p className="text-[9px] font-mono text-slate-500 uppercase">
                                  {project.projectId}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-4 text-[11px] text-slate-300 font-semibold uppercase">
                            {project.clientName}
                          </td>
                          <td className="px-3 py-4 text-[11px] text-slate-300 font-semibold uppercase">
                            {project.status}
                          </td>

                          <td className="px-3 py-4 text-right space-x-3">
                            {/* Button to View/Review the report */}
                            <button
                              onClick={() =>
                                navigate(`/review/${project.id}`, {
                                  state: { preFill: project },
                                })
                              }
                              className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-2 rounded-xl text-[9px] font-black uppercase transition-all"
                            >
                              Open Report
                            </button>

                            {/* THE UPDATE BUTTON: Confirm & Forward 
                            <button
                              onClick={() => handleConfirmProject(project.id, project.projectName)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg flex-inline items-center gap-2"
                            >
                              <CheckCircle size={12} className="inline mr-1" /> Confirm & Forward
                            </button>*/}
                          </td>
                        </tr>
                      ))}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
      </div>
    </ControlCenterTableShell>
  );
};

export default ConfirmedInspections;
