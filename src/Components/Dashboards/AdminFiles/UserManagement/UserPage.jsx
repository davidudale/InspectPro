import React, { useEffect, useMemo, useState } from "react";
import AdminNavbar from "../../AdminNavbar";
import SuperAdminNavbar from "../../SuperAdminNavbar";
import SuperAdminSidebar from "../../SuperAdminSidebar";
import { PlusCircle, Edit2, Trash2, User, X, Save, Lock, ChevronLeft, ChevronRight } from "lucide-react";
import AdminSidebar from "../../AdminSidebar";
import TableQueryControls from "../../../Common/TableQueryControls";
import { db, secondaryAuth, rtdb } from "../../../Auth/firebase";
import {
  collection,
  onSnapshot,
  doc,
  deleteDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { createUserWithEmailAndPassword, sendEmailVerification } from "firebase/auth";
import { onValue, ref as rtdbRef } from "firebase/database";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../../utils/toast";
import { useConfirmDialog } from "../../../Common/ConfirmDialog";
import { groupRowsByOption, TABLE_GROUP_NONE } from "../../../../utils/tableGrouping";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../../Auth/AuthContext";
import ExternalNavbar from "../../ExternalDashboard/ExternalNavbar";
import ExternalSideBar from "../../ExternalDashboard/ExternalSideBar";
import { getVerificationActionCodeSettings } from "../../../../utils/emailVerification";
const DEFAULT_ROLE = "Inspector";
const ROLE_OPTIONS = [
  "Admin",
  "Lead Inspector",
  "Inspector",
  "Manager",
  "External_Reviewer",
  "Internal_Reviewer",
];
const REVIEWER_TYPE_OPTIONS = [
  "Verification Lead Officer",
  "Verification officer_1",
  "Verification officer_2",
  "Verification officer_3",
  "Verification officer_4",
  "Verification officer_5",
  "Verification officer_6",
  "Verification officer_7",
];
const EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  role: DEFAULT_ROLE,
  reviewerType: "",
  clientId: "",
  clientName: "",
};
const DEFAULT_GROUP_BY = "clientRole";
const PINNED_CLIENT_NAME = "Phenomenal Energy";

const UserPage = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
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
    row?.updatedAt || row?.createdAt || row?.timestamp || 0;

  const formatTimestamp = (value) => {
    const millis = toMillis(value);
    if (!millis) return "—";
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(millis));
  };

  const getUserName = (user) =>
    user?.fullName || user?.displayName || user?.name || "Unnamed User";
  const getUserRole = (user) => user?.role || DEFAULT_ROLE;
  const getClientName = (user) => user?.clientName || PINNED_CLIENT_NAME;
  const isPinnedClientName = (value) =>
    String(value || "").trim().toLowerCase() === PINNED_CLIENT_NAME.toLowerCase();

  const formatLastSeen = (value, isOnline = false) => {
    if (isOnline) return "Active now";
    const millis = toMillis(value);
    if (!millis) return "Never";

    const diffMs = Date.now() - millis;
    const minutes = Math.floor(diffMs / 60000);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;

    return formatTimestamp(value);
  };

  const getPresenceMeta = (entry) => {
    const livePresence = presenceByUserId[String(entry?.id || "").trim()] || null;
    const isOnline = String(livePresence?.state || "").toLowerCase() === "online";

    return isOnline
      ? {
          isOnline: true,
          label: "Y",
          className:
            "bg-emerald-500/15 text-emerald-300 border border-emerald-500/20",
          dotClassName: "bg-emerald-400",
        }
      : {
          isOnline: false,
          label: "N",
          className: "bg-slate-800 text-slate-300 border border-slate-700",
          dotClassName: "bg-slate-500",
        };
  };

  const [users, setUsers] = useState([]);
  const [presenceByUserId, setPresenceByUserId] = useState({});
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState([]);
  const [roleFilter, setRoleFilter] = useState("all");
  const [groupBy, setGroupBy] = useState(DEFAULT_GROUP_BY);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { openConfirm, ConfirmDialog } = useConfirmDialog();
  const isSuperAdmin = user?.role === "Super_Admin";
  
  const isExternalReviewer = user?.role === "External_Reviewer";
  const availableRoleOptions = isExternalReviewer
    ? ["External_Reviewer"]
    : ROLE_OPTIONS;
  const effectiveRoleFilter = isExternalReviewer ? "External_Reviewer" : roleFilter;

  useEffect(() => {
    const requestedRole = searchParams.get("role");
    if (requestedRole) {
      setRoleFilter(requestedRole);
    }
  }, [searchParams]);

  useEffect(() => {
    setCurrentPage(1);
  }, [roleFilter, groupBy]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "users"), (snapshot) => {
      setUsers(snapshot.docs.map((userDoc) => ({ id: userDoc.id, ...userDoc.data() })));
      setLoading(false);
    });

    return () => unsub();
  }, []);
  useEffect(() => {
    const unsubscribe = onValue(rtdbRef(rtdb, "status"), (snapshot) => {
      setPresenceByUserId(snapshot.val() || {});
    });

    return () => unsubscribe();
  }, []);
  useEffect(() => {
    const unsubClients = onSnapshot(collection(db, "clients"), (snapshot) => {
      setClients(snapshot.docs.map((clientDoc) => ({ id: clientDoc.id, ...clientDoc.data() })));
    });

    return () => unsubClients();
  }, []);

  const handleOpenModal = (user = null) => {
    if (user) {
      setEditingUser(user);
      setFormData({
        name: getUserName(user),
        email: user.email || "",
        password: "",
        role: user.role || DEFAULT_ROLE,
        reviewerType: user.reviewerType || "",
        clientId: user.clientId || "",
        clientName: user.clientName || "",
      });
    } else {
      setEditingUser(null);
      setFormData({
        ...EMPTY_FORM,
        role:
          searchParams.get("role") === "External_Reviewer"
            ? "External_Reviewer"
            : EMPTY_FORM.role,
      });
    }

    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingUser(null);
    setFormData(EMPTY_FORM);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      if (editingUser) {
        const userRef = doc(db, "users", editingUser.id);
        const { password: _password, ...profileData } = formData;
        const normalizedProfileData =
          profileData.role === "External_Reviewer"
            ? profileData
            : { ...profileData, reviewerType: "", clientId: "", clientName: "" };

        await updateDoc(userRef, {
          ...normalizedProfileData,
          name: normalizedProfileData.name,
          fullName: normalizedProfileData.name,
          displayName: normalizedProfileData.name,
          updatedAt: serverTimestamp(),
        });

        toast.success("User profile updated.");
      } else {
        const userCredential = await createUserWithEmailAndPassword(
          secondaryAuth,
          formData.email,
          formData.password,
        );

        const newUserId = userCredential.user.uid;
        const { password: _password, ...dataToSave } = formData;
        const normalizedDataToSave =
          dataToSave.role === "External_Reviewer"
            ? dataToSave
            : { ...dataToSave, reviewerType: "", clientId: "", clientName: "" };

        await setDoc(doc(db, "users", newUserId), {
          ...normalizedDataToSave,
          name: normalizedDataToSave.name,
          fullName: normalizedDataToSave.name,
          displayName: normalizedDataToSave.name,
          isOnline: false,
          presenceState: "offline",
          lastSeen: serverTimestamp(),
          lastActiveAt: serverTimestamp(),
          mustChangePassword: true,
          passwordChangedAt: null,
          emailNotificationsEnabled: true,
          notificationChannels: {
            email: true,
          },
          createdByUserId: user?.uid || "",
          createdByUserName:
            user?.fullName || user?.name || user?.displayName || user?.email || "",
          createdByReviewerType: user?.reviewerType || "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          authUid: newUserId,
        });

        let verificationEmailSent = false;
        if (normalizedDataToSave.role !== "Admin") {
          try {
            await sendEmailVerification(
              userCredential.user,
              getVerificationActionCodeSettings(),
            );
            verificationEmailSent = true;
            console.info("Verification email sent successfully.", {
              uid: newUserId,
              email: normalizedDataToSave.email,
              role: normalizedDataToSave.role,
            });
          } catch (verificationError) {
            console.error("Verification email failed to send.", {
              uid: newUserId,
              email: normalizedDataToSave.email,
              role: normalizedDataToSave.role,
              code: verificationError?.code || "unknown",
              message: verificationError?.message || "Unknown verification email error.",
            });
            toast.warning(
              `User profile created, but the verification email could not be sent: ${getToastErrorMessage(
                verificationError,
                "Please verify the Firebase email configuration and try again.",
              )}`,
            );
          }
        }

        await secondaryAuth.signOut();
        if (normalizedDataToSave.role === "Admin") {
          toast.success("Admin profile created.");
        } else if (verificationEmailSent) {
          toast.success("User profile created and verification email sent.");
        }
      }

      handleCloseModal();
    } catch (error) {
      console.error("Critical Auth/DB Error:", error);
      if (error.code === "auth/email-already-in-use") {
        toast.error("Email is already registered.");
      } else if (error.code === "auth/weak-password") {
        toast.error("Password must be at least 6 characters.");
      } else {
        toast.error(getToastErrorMessage(error, "Unable to save the user profile."));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id, name, role = "") => {
    if (String(role).toUpperCase() === "ADMIN") {
      return;
    }

    const confirmed = await openConfirm({
      title: "Remove User",
      message: `Permanently remove ${name} from the directory?`,
      confirmLabel: "Remove",
      cancelLabel: "Cancel",
      tone: "danger",
    });

    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, "users", id));
      toast.success("User profile deleted.");
    } catch {
      toast.error("You do not have permission to delete this user.");
    }
  };

  const filteredUsers = useMemo(
    () =>
      [...users]
        .filter((entry) => {
          const normalizedRole = String(entry.role || DEFAULT_ROLE).trim();
          if (normalizedRole === "Super_Admin") {
            return false;
          }

          const matchesRole =
            effectiveRoleFilter === "all" ||
            normalizedRole === effectiveRoleFilter;
          const matchesCreator = !isExternalReviewer
            ? true
            : String(entry.createdByUserId || "").trim() === String(user?.uid || "").trim();
          return matchesRole && matchesCreator;
        })
        .sort((a, b) => {
          const aPinnedClient = isPinnedClientName(getClientName(a));
          const bPinnedClient = isPinnedClientName(getClientName(b));
          if (aPinnedClient !== bPinnedClient) return aPinnedClient ? -1 : 1;

          const clientComparison = getClientName(a).localeCompare(getClientName(b));
          if (clientComparison) return clientComparison;

          const roleComparison = getUserRole(a).localeCompare(getUserRole(b));
          if (roleComparison) return roleComparison;

          const nameComparison = getUserName(a).localeCompare(getUserName(b));
          if (nameComparison) return nameComparison;

          return toMillis(getRowTimestamp(b)) - toMillis(getRowTimestamp(a));
        }),
    [effectiveRoleFilter, isExternalReviewer, user?.uid, users],
  );

  const usersWithIndex = useMemo(
    () => filteredUsers.map((item, idx) => ({ ...item, globalIndex: idx + 1 })),
    [filteredUsers],
  );

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage) || 1;
  const validCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = (validCurrentPage - 1) * itemsPerPage;

  const pagedUsers = useMemo(
    () => usersWithIndex.slice(startIndex, startIndex + itemsPerPage),
    [usersWithIndex, startIndex, itemsPerPage],
  );

  const groupedUsers = useMemo(
    () => {
      const groups = groupRowsByOption(pagedUsers, groupBy, [
        {
          value: "role",
          label: "Role",
          getValue: getUserRole,
          emptyLabel: DEFAULT_ROLE,
        },
        {
          value: "client",
          label: "Client",
          getValue: getClientName,
          emptyLabel: "Phenomenal Energy",
        },
        {
          value: DEFAULT_GROUP_BY,
          label: "Client / Role",
          getValue: (user) => `${getClientName(user)} / ${getUserRole(user)}`,
          emptyLabel: "Phenomenal Energy / Role",
        },
      ]);

      if (groupBy !== "client" && groupBy !== DEFAULT_GROUP_BY) {
        return groups;
      }

      return [...groups].sort((a, b) => {
        const aPinnedClient = isPinnedClientName(String(a.label || "").split("/")[0]);
        const bPinnedClient = isPinnedClientName(String(b.label || "").split("/")[0]);
        if (aPinnedClient !== bPinnedClient) return aPinnedClient ? -1 : 1;
        return a.label.localeCompare(b.label);
      });
    },
    [pagedUsers, groupBy],
  );

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      {isSuperAdmin ? <SuperAdminNavbar /> : isExternalReviewer ? <ExternalNavbar /> : <AdminNavbar />}
      {ConfirmDialog}
      <div className="flex flex-1 relative">
        {isSuperAdmin ? <SuperAdminSidebar /> : isExternalReviewer ? <ExternalSideBar /> : <AdminSidebar />}
        <main className="flex-1 ml-16 lg:ml-64 p-4 lg:p-8 min-h-[calc(100vh-73px)] overflow-y-auto bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-slate-900/50 via-slate-950 to-slate-950">
          <div className="max-w-8xl mx-auto max-h-7xl">
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-2xl font-bold text-white tracking-tight uppercase">
                {isExternalReviewer ? "Reviewer User Management" : "User Management"}
              </h1>
              <button
                className="flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-lg font-bold text-sm transition-all shadow-lg shadow-orange-900/20 active:scale-95"
                onClick={() => handleOpenModal()}
                title="Add User"
                aria-label="Add User"
              >
                <PlusCircle size={16} />
                Add User
              </button>
            </div>

            <div className="bg-slate-900/40  border border-slate-800 rounded-2xl overflow-hidden backdrop-blur-sm shadow-2xl">
              {loading ? (
                <div className="p-20 flex flex-col items-center gap-4">
                  <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-orange-500"></div>
                  <p className="text-slate-500 text-sm animate-pulse uppercase tracking-widest">
                    Querying Records...
                  </p>
                </div>
              ) : (
                <>
                  <TableQueryControls
                    filters={[
                      {
                        key: "role",
                        label: "Role Filter",
                        value: roleFilter,
                        onChange: setRoleFilter,
                        options: [
                          { value: "all", label: "All Roles" },
                          ...availableRoleOptions.map((role) => ({
                            value: role,
                            label: role,
                          })),
                        ],
                      },
                    ]}
                    groupBy={groupBy}
                    onGroupByChange={setGroupBy}
                    groupOptions={[
                      { value: TABLE_GROUP_NONE, label: "No Grouping" },
                      { value: DEFAULT_GROUP_BY, label: "Client / Role" },
                      { value: "client", label: "Client" },
                      { value: "role", label: "Role" },
                    ]}
                  />
                <div className="table-scroll-region max-h-[calc(100vh-21rem)] min-h-[340px] overflow-x-auto overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-20 bg-slate-900 shadow-sm shadow-black/50">
                      <tr className="bg-slate-900 border-b border-slate-800">
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          S/N
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Full Name
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Email
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Authorization
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Client
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Status
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Last Seen
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Date Created
                        </th>
                        <th className="bg-slate-900 p-4 text-xs font-semibold uppercase tracking-wider text-slate-300 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {groupedUsers.map((group) => (
                        <React.Fragment key={group.key}>
                          {groupBy !== TABLE_GROUP_NONE ? (
                            <tr className="bg-slate-950/80">
                              <td
                                colSpan="9"
                                className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-orange-400"
                              >
                                {group.label} 
                              </td>
                            </tr>
                          ) : null}
                        {group.items.map((user, index) => (
                          <tr
                            key={user.id}
                            className="hover:bg-slate-800/20 transition-colors group"
                          >
                            <td className="p-4 text-sm font-semibold text-slate-300">
                              {user.globalIndex || index + 1 + startIndex}
                            </td>
                            <td className="p-4">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-orange-600/20 flex items-center justify-center text-orange-500 font-bold border border-orange-500/20 shadow-inner">
                                  {getUserName(user).charAt(0).toUpperCase()}
                                </div>
                                <span className="text-sm font-semibold text-white">
                                  {getUserName(user)}
                                </span>
                              </div>
                            </td>
                            <td className="p-4 text-sm text-slate-300 font-mono">
                              {user.email}
                            </td>
                            <td className="p-4">
                              <span
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide ${
                                  getUserRole(user) === "Admin"
                                    ? "bg-orange-600/20 text-orange-400 border border-orange-500/20"
                                    : "bg-slate-800 text-slate-300"
                                }`}
                              >
                                {getUserRole(user)}
                              </span>
                            </td>
                            <td className="p-4 text-sm text-slate-300">
                              {getClientName(user)}
                            </td>
                            <td className="p-4">
                              <span
                                className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${getPresenceMeta(user).className}`}
                              >
                                
                                {getPresenceMeta(user).label}
                              </span>
                            </td>
                            <td className="p-4 text-sm text-slate-300">
                              {formatLastSeen(
                                user.lastSeen || user.lastActiveAt,
                                getPresenceMeta(user).isOnline,
                              )}
                            </td>
                            <td className="p-4 text-sm text-slate-300">
                              {formatTimestamp(getRowTimestamp(user))}
                            </td>
                            <td className="p-4 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => handleOpenModal(user)}
                                  title="Edit User"
                                  aria-label={`Edit ${getUserName(user)}`}
                                  className="p-2 text-slate-400 hover:text-orange-500 hover:bg-slate-800 transition-colors bg-slate-900/50 border border-slate-800 rounded-lg shadow-sm"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  onClick={() =>
                                    handleDelete(user.id, getUserName(user), user.role)
                                  }
                                  title={
                                    String(user.role).toUpperCase() === "ADMIN"
                                      ? "Admin users cannot be deleted"
                                      : "Delete User"
                                  }
                                  aria-label={`Delete ${getUserName(user)}`}
                                  disabled={String(user.role).toUpperCase() === "ADMIN"}
                                  className={`p-2 transition-colors bg-slate-900/50 border border-slate-800 rounded-lg shadow-sm ${
                                    String(user.role).toUpperCase() === "ADMIN"
                                      ? "text-slate-700 cursor-not-allowed opacity-50"
                                      : "text-slate-400 hover:text-red-500 hover:bg-slate-800"
                                  }`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        </React.Fragment>
                      ))}
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan="9" className="p-12 text-center text-sm font-medium text-slate-500">
                            No users found matching the selected filters.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>

                {filteredUsers.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-slate-800 bg-slate-900/30">
                    <div className="text-xs text-slate-400">
                      Showing{" "}
                      <span className="font-semibold text-white">
                        {startIndex + 1}
                      </span>{" "}
                      to{" "}
                      <span className="font-semibold text-white">
                        {Math.min(startIndex + itemsPerPage, filteredUsers.length)}
                      </span>{" "}
                      of{" "}
                      <span className="font-semibold text-white">
                        {filteredUsers.length}
                      </span>{" "}
                      users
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
                )}
                </>
              )}
            </div>
          </div>
        </main>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-8 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={handleCloseModal}
              className="absolute top-6 right-6 text-slate-500 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>

            <h2 className="text-xl font-bold text-white mb-6 uppercase tracking-tight flex items-center gap-2">
              <User size={20} className="text-orange-500" />
              {editingUser ? "Edit Profile" : "Create New Profile"}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                  Full Name
                </label>
                <input
                  required
                  type="text"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-white focus:outline-none focus:border-orange-500 transition-all shadow-inner"
                  value={formData.name}
                  onChange={(event) =>
                    setFormData({ ...formData, name: event.target.value })
                  }
                  placeholder="e.g. John Doe"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-white focus:outline-none focus:border-orange-500 transition-all shadow-inner disabled:opacity-60 disabled:cursor-not-allowed"
                  value={formData.email}
                  onChange={(event) =>
                    setFormData({ ...formData, email: event.target.value })
                  }
                  placeholder="name@company.com"
                  disabled={Boolean(editingUser)}
                />
                {editingUser && (
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide ml-1">
                    Email updates are disabled here to avoid auth mismatch.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                  Access Password
                </label>
                <div className="relative">
                  <input
                    required={!editingUser}
                    type="password"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 pl-10 text-sm text-white focus:outline-none focus:border-orange-500 transition-all shadow-inner"
                    value={formData.password}
                    onChange={(event) =>
                      setFormData({ ...formData, password: event.target.value })
                    }
                    placeholder={
                      editingUser
                        ? "Leave blank to keep current password"
                        : "••••••••"
                    }
                  />
                  <Lock
                    size={14}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600"
                  />
                </div>
                {editingUser && (
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide ml-1">
                    Password changes are not available from this form.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                  Access Role
                </label>
                <select
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-white focus:outline-none focus:border-orange-500 transition-all appearance-none cursor-pointer"
                  value={formData.role}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      role: event.target.value,
                      reviewerType:
                        event.target.value === "External_Reviewer"
                          ? formData.reviewerType
                          : "",
                      clientId:
                        event.target.value === "External_Reviewer"
                          ? formData.clientId
                          : "",
                      clientName:
                        event.target.value === "External_Reviewer"
                          ? formData.clientName
                          : "",
                    })
                  }
                >
                  {availableRoleOptions.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>

              {formData.role === "External_Reviewer" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                      Reviewer Type
                    </label>
                    <select
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-white focus:outline-none focus:border-orange-500 transition-all appearance-none cursor-pointer"
                      value={formData.reviewerType}
                      onChange={(event) =>
                        setFormData({ ...formData, reviewerType: event.target.value })
                      }
                    >
                      <option value="">Select reviewer type</option>
                      {REVIEWER_TYPE_OPTIONS.map((reviewerType) => (
                        <option key={reviewerType} value={reviewerType}>
                          {reviewerType}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                      Assigned Client
                    </label>
                    <select
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-sm text-white focus:outline-none focus:border-orange-500 transition-all appearance-none cursor-pointer"
                      value={formData.clientId}
                      onChange={(event) => {
                        const selectedClient = clients.find(
                          (client) => client.id === event.target.value,
                        );
                        setFormData({
                          ...formData,
                          clientId: event.target.value,
                          clientName: selectedClient?.name || "",
                        });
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
                </div>
              ) : null}

              <div className="pt-4">
                <button
                  disabled={isSubmitting}
                  type="submit"
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white py-3.5 rounded-xl font-bold uppercase text-xs tracking-widest transition-all flex items-center justify-center gap-2 shadow-lg shadow-orange-900/40 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <>
                      <Save size={16} />
                      {editingUser ? "Update Profile" : "Authorize User"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserPage;
