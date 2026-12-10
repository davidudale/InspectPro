import React, { useState, useEffect, useMemo } from "react";
import { auth, db } from "../../../Auth/firebase";
import {
  collection,
  onSnapshot,
  query,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  orderBy,
} from "firebase/firestore";
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  Check,
  X,
  Cog,
  Package,
  AlertTriangle,
  Layers,
  Ruler,
  Droplets,
  Factory,
  Container,
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import ManagerNavbar from "../../ManagerFile/ManagerNavbar";
import ManagerSidebar from "../../ManagerFile/ManagerSidebar";
import SupervisorNavbar from "../../SupervisorFiles/SupervisorNavbar";
import SupervisorSidebar from "../../SupervisorFiles/SupervisorSidebar";
import InspectorNavbar from "../../InspectorsFile/InspectorNavbar";
import InspectorSidebar from "../../InspectorsFile/InspectorSidebar";
import ExternalNavbar from "../../ExternalDashboard/ExternalNavbar";
import ExternalSideBar from "../../ExternalDashboard/ExternalSideBar";
import TableQueryControls from "../../../Common/TableQueryControls";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../../utils/toast";
import { useConfirmDialog } from "../../../Common/ConfirmDialog";
import { useAuth } from "../../../Auth/AuthContext";
import { groupRowsByOption, TABLE_GROUP_NONE } from "../../../../utils/tableGrouping";

// Expanded list including major Oil & Gas equipment categories

const baseAssetTypes = [
  // Static Equipment
  { label: "Pressure Vessel (V)", prefix: "V-", category: "Static" },
  { label: "Heat Exchanger (E)", prefix: "E-", category: "Static" },
  { label: "Storage Tank (T)", prefix: "T-", category: "Static" },
  //{ label: "Distillation Column (C)", prefix: "C-", category: "Static" },
  //{ label: "Fired Heater / Furnace (F)", prefix: "F-", category: "Static" },
  //{ label: "Reactors (R)", prefix: "R-", category: "Static" },
  //{ label: "Separator (S)", prefix: "S-", category: "Static" },
  //{ label: "Boiler (B)", prefix: "B-", category: "Static" },
  // Rotating Equipment
  { label: "Centrifugal Pump (P)", prefix: "P-", category: "Rotating" },
  { label: "Reciprocating Pump (RP)", prefix: "RP-", category: "Rotating" },
  { label: "Centrifugal Compressor (K)", prefix: "K-", category: "Rotating" },
  { label: "Reciprocating Compressor (RK)", prefix: "RK-", category: "Rotating" },
  { label: "Gas Turbine (GT)", prefix: "GT-", category: "Rotating" },
  { label: "Steam Turbine (ST)", prefix: "ST-", category: "Rotating" },
  // Piping & Others
  //{ label: "Piping Circuit (PI)", prefix: "PI-", category: "Piping" },
  { label: "Flare Stack (FS)", prefix: "FS-", category: "Infrastructure" },
  //{ label: "Pig Launcher/Receiver (PL)", prefix: "PL-", category: "Piping" },
 // { label: "Christmas Tree (XT)", prefix: "XT-", category: "Subsea/Wellhead" },
];

const baseStatuses = ["In-Service", "Out-of-Service", "Mothballed", "Decommissioned"];
const baseServices = ["Hydrocarbon", "Steam", "Cooling Water", "Flare Gas", "Lube Oil"];

const EquipmentManager = () => {
  const { user } = useAuth();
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
  const [equipment, setEquipment] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [groupBy, setGroupBy] = useState(TABLE_GROUP_NONE);
  const [editingId, setEditingId] = useState(null);
  const { openConfirm, ConfirmDialog } = useConfirmDialog();
  const [assetTypes, setAssetTypes] = useState(baseAssetTypes);

  const [statuses, setStatuses] = useState(baseStatuses);
  const [services, setServices] = useState(baseServices);
  const role = user?.role || "Admin";
  const isSupervisorRole = role === "Lead Inspector";
  const isExternalRole = role === "External_Reviewer";
  const Navbar =
    role === "Admin"
      ? AdminNavbar
      : role === "Manager"
        ? ManagerNavbar
        : isExternalRole
          ? ExternalNavbar
          : isSupervisorRole
            ? SupervisorNavbar
            : InspectorNavbar;
  const Sidebar =
    role === "Admin"
      ? AdminSidebar
      : role === "Manager"
        ? ManagerSidebar
        : isExternalRole
          ? ExternalSideBar
          : isSupervisorRole
            ? SupervisorSidebar
            : InspectorSidebar;

  // --- NEW: TOGGLE STATES ---
  const [addingField, setAddingField] = useState(null); // 'type', 'service', or 'status'
  const [tempValue, setTempValue] = useState("");
  const [newAsset, setNewAsset] = useState({
    tagNumber: "",
    description: "",
    nominalThickness: "",
    materialSpec: "",
    service: "Hydrocarbon",
    status: "In-Service",
    assetType: "",
  });

  useEffect(() => {
    const qAssets = query(
      collection(db, "equipment"),
      orderBy("tagNumber", "asc"),
    );
    const unsubAssets = onSnapshot(qAssets, (snapshot) => {
      const nextEquipment = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setEquipment(nextEquipment);

      const typeSet = new Set(
        nextEquipment
          .map((asset) => (asset.assetType || "").trim())
          .filter(Boolean),
      );
      setAssetTypes(() => {
        const map = new Map(
          baseAssetTypes.map((t) => [t.label.toLowerCase(), t]),
        );
        typeSet.forEach((label) => {
          const key = label.toLowerCase();
          if (!map.has(key)) {
            map.set(key, { label, prefix: "C-", category: "Custom" });
          }
        });
        return Array.from(map.values());
      });

      const serviceSet = new Set(
        nextEquipment
          .map((asset) => (asset.service || "").trim())
          .filter(Boolean),
      );
      setServices(() => {
        const merged = [...baseServices, ...Array.from(serviceSet)];
        return Array.from(new Set(merged));
      });

      const statusSet = new Set(
        nextEquipment
          .map((asset) => (asset.status || "").trim())
          .filter(Boolean),
      );
      setStatuses(() => {
        const merged = [...baseStatuses, ...Array.from(statusSet)];
        return Array.from(new Set(merged));
      });
    });
    return () => unsubAssets();
  }, []);

  const handleTypeChange = (typeName) => {
    // FIX: Check for the 'Add More' value before searching the array
    if (typeName === "ADD_NEW") {
      setAddingField("type");
      return;
    }

    const selected = assetTypes.find((t) => t.label === typeName);
    if (selected) {
      setNewAsset({
        ...newAsset,
        assetType: selected.label,
        description: selected.label,
        tagNumber: editingId ? newAsset.tagNumber : "",
      });
    }
  };

  const handleOpenEdit = (asset) => {
    setEditingId(asset.id);
    setNewAsset(asset);
    setIsModalOpen(true);
  };

  const handleDelete = async (id, tag) => {
    const confirmed = await openConfirm({
      title: "Remove Equipment",
      message: `CRITICAL: Remove Equipment ${tag} from master registry?`,
      confirmLabel: "Remove",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteDoc(doc(db, "equipment", id));
      toast.success(`${tag} removed successfully.`);
    } catch (err) {
      toast.error("Unable to delete the equipment.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (addingField && tempValue.trim()) {
        const normalized = tempValue.trim();
        if (addingField === "type") {
          const exists = assetTypes.some(
            (t) => t.label.toLowerCase() === normalized.toLowerCase(),
          );
          if (!exists) {
            setAssetTypes((prev) => [
              ...prev,
              { label: normalized, prefix: "C-", category: "Custom" },
            ]);
          }
          setNewAsset((prev) => ({
            ...prev,
            assetType: normalized,
            description: normalized,
          }));
        } else if (addingField === "service") {
          const exists = services.some(
            (s) => s.toLowerCase() === normalized.toLowerCase(),
          );
          if (!exists) {
            setServices((prev) => [...prev, normalized]);
          }
          setNewAsset((prev) => ({ ...prev, service: normalized }));
        } else if (addingField === "status") {
          const exists = statuses.some(
            (s) => s.toLowerCase() === normalized.toLowerCase(),
          );
          if (!exists) {
            setStatuses((prev) => [...prev, normalized]);
          }
          setNewAsset((prev) => ({ ...prev, status: normalized }));
        }
        setTempValue("");
        setAddingField(null);
      }
      if (editingId) {
        await updateDoc(doc(db, "equipment", editingId), {
          ...newAsset,
          updatedAt: serverTimestamp(),
        });
        toast.success("Equipment updated.");
      } else {
        await addDoc(collection(db, "equipment"), {
          ...newAsset,
          createdAt: serverTimestamp(),
        });
        await addDoc(collection(db, "activity_logs"), {
                message: `Equipment Added: ${newAsset.description}`,
                target: "",
                userEmail: auth.currentUser?.email || "system@local",
                type: "info",
                timestamp: serverTimestamp(),
              });
        
        toast.success("Equipment added.");
      }
      handleCloseModal();
    } catch (err) {
      toast.error(getToastErrorMessage(err, "Unable to save the equipment."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddCustom = () => {
    if (!tempValue.trim()) {
      setAddingField(null);
      return;
    }

    if (addingField === "type") {
      const newEntry = { label: tempValue, prefix: "C-", category: "Custom" };
      setAssetTypes([...assetTypes, newEntry]);
      setNewAsset({
        ...newAsset,
        assetType: tempValue,
        description: tempValue,
      });
    } else if (addingField === "service") {
      setServices([...services, tempValue]);
      setNewAsset({ ...newAsset, service: tempValue });
    } else if (addingField === "status") {
      setStatuses([...statuses, tempValue]);
      setNewAsset({ ...newAsset, status: tempValue });
    }

    setTempValue("");
    setAddingField(null);
    toast.info("Custom option added.");
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setNewAsset({
      tagNumber: "",
      description: "",
      nominalThickness: "",
      materialSpec: "",
      service: "Hydrocarbon",
      status: "In-Service",
      assetType: "",
    });
  };

  const filteredEquipment = useMemo(() => {
    const normalizedSearch = searchTerm.toLowerCase();

    return equipment
      .filter((asset) => {
        const matchesSearch =
          String(asset.tagNumber || "").toLowerCase().includes(normalizedSearch) ||
          String(asset.assetType || "").toLowerCase().includes(normalizedSearch) ||
          String(asset.materialSpec || "").toLowerCase().includes(normalizedSearch);
        const matchesStatus =
          statusFilter === "all" ||
          String(asset.status || "").toLowerCase() === statusFilter;

        return matchesSearch && matchesStatus;
      })
      .sort(
        (a, b) => toMillis(getRowTimestamp(b)) - toMillis(getRowTimestamp(a)),
      );
  }, [equipment, searchTerm, statusFilter]);

  const groupedEquipment = useMemo(
    () =>
      groupRowsByOption(filteredEquipment, groupBy, [
        {
          value: "status",
          label: "Status",
          getValue: (asset) => asset.status,
          emptyLabel: "Unassigned Status",
        },
        {
          value: "service",
          label: "Service",
          getValue: (asset) => asset.service,
          emptyLabel: "Unassigned Service",
        },
        {
          value: "category",
          label: "Category",
          getValue: (asset) =>
            assetTypes.find((type) => type.label === asset.assetType)?.category || "N/A",
        },
      ]),
    [assetTypes, filteredEquipment, groupBy],
  );
  const serialNumbers = useMemo(
    () => new Map(filteredEquipment.map((asset, index) => [asset.id, index + 1])),
    [filteredEquipment],
  );
  const formatTimestamp = (value) => {
    const millis = toMillis(value);
    if (!millis) return "N/A";
    return new Date(millis).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      <Navbar />
      {ConfirmDialog}
      <div className="flex flex-1">
        <Sidebar />
        <main className="flex-1 ml-16 lg:ml-64 p-4 sm:p-6 lg:p-8 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-slate-900/50 via-slate-950 to-slate-950">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between mb-10 gap-6">
              <div>
                <h1 className="text-3xl font-bold uppercase tracking-tighter text-white">
                  Equipments
                </h1>
                <p className="text-slate-500 text-[10px] font-bold uppercase tracking-[0.3em] mt-2">
                  Comprehensive Equipment Registry
                </p>
              </div>

              <div className="flex flex-col md:flex-row items-center gap-4">
                <div className="relative group w-full md:w-80">
                  <Search
                    size={16}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-orange-500 transition-colors"
                  />
                  <input
                    type="text"
                    placeholder="Search by Tag, Type, or Material..."
                    className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl py-3.5 pl-12 pr-4 text-xs focus:border-orange-500 outline-none transition-all backdrop-blur-sm shadow-inner"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => setIsModalOpen(true)}
                  title="Add Equipment"
                  aria-label="Add Equipment"
                  className="bg-orange-600 hover:bg-orange-700 text-white px-6 py-3.5 rounded-2xl font-bold uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 shadow-lg transition-all"
                >
                  <Plus size={16} /> Add Equipment
                </button>
              </div>
            </div>

            {/* TABULAR INTERFACE */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] overflow-hidden backdrop-blur-md shadow-2xl">
              <TableQueryControls
                filters={[
                  {
                    key: "status",
                    label: "Status Filter",
                    value: statusFilter,
                    onChange: setStatusFilter,
                    options: [
                      { value: "all", label: "All Statuses" },
                      ...statuses.map((status) => ({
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
                  { value: "status", label: "Status" },
                  { value: "service", label: "Service" },
                  { value: "category", label: "Category" },
                ]}
              />
              <div className="table-scroll-region max-h-[calc(100vh-22rem)] min-h-[340px] overflow-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-20 bg-slate-950 shadow-sm shadow-black/50">
                    <tr className="border-b border-slate-800 bg-slate-950">
                      <th className="bg-slate-950 px-6 py-4 font-semibold text-slate-300 uppercase tracking-wider">
                        S/N
                      </th>
                      <th className="bg-slate-950 px-6 py-4 font-semibold text-slate-300 uppercase tracking-wider">
                        Asset Identity
                      </th>
                      <th className="bg-slate-950 px-6 py-4 font-semibold text-slate-300 uppercase tracking-wider">
                        Category
                      </th>
                      <th className="bg-slate-950 px-6 py-4 font-semibold text-slate-300 uppercase tracking-wider">
                        Technical Specs
                      </th>
                      <th className="bg-slate-950 px-6 py-4 font-semibold text-slate-300 uppercase tracking-wider">
                        Process / Status
                      </th>
                      <th className="bg-slate-950 px-6 py-4 font-semibold text-slate-300 uppercase tracking-wider">
                        Date Added
                      </th>
                      <th className="bg-slate-950 px-6 py-4 font-semibold text-slate-300 uppercase tracking-wider text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {groupedEquipment.map((group) => (
                      <React.Fragment key={group.key}>
                        {groupBy !== TABLE_GROUP_NONE ? (
                          <tr className="bg-slate-950/80">
                            <td
                              colSpan="7"
                              className="px-6 py-3  font-black uppercase tracking-[0.22em] text-orange-400"
                            >
                              {group.label} ({group.items.length})
                            </td>
                          </tr>
                        ) : null}
                        {group.items.map((asset) => (
                          <tr
                            key={asset.id}
                            className="group hover:bg-white/5 transition-colors"
                          >
                          <td className="p-6 font-black text-slate-500">
                            {serialNumbers.get(asset.id)}
                          </td>
                          <td className="p-6">
                          <div className="flex items-center gap-4">
                            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-orange-500">
                              <Cog size={18} />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-white uppercase tracking-tight group-hover:text-orange-500 transition-colors">
                                {asset.description}
                              </p>
                              <p className="text-[9px] text-slate-500 font-bold uppercase">
                                {asset.tagNumber}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="p-6">
                          <div className="flex items-center gap-2">
                            <Factory size={12} className="text-slate-600" />
                            <span className=" font-bold text-slate-400 uppercase tracking-widest">
                              {assetTypes.find(
                                (t) => t.label === asset.assetType,
                              )?.category || "N/A"}
                            </span>
                          </div>
                        </td>
                        <td className="p-6">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2  font-mono text-slate-300">
                              <Ruler size={10} className="text-orange-500" />{" "}
                              {asset.nominalThickness} mm
                            </div>
                            <div className="flex items-center gap-2  font-mono text-slate-500 uppercase">
                              <Layers size={10} className="text-slate-700" />{" "}
                              {asset.materialSpec}
                            </div>
                          </div>
                         </td>
                         <td className="p-6">
                           <div className="flex flex-col gap-2">
                            <span className="text-[9px] font-bold text-slate-400 uppercase flex items-center gap-1">
                              <Droplets size={10} className="text-blue-500" />{" "}
                              {asset.service}
                            </span>
                            <span
                              className={`w-fit px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-tighter border ${
                                asset.status === "In-Service"
                                  ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/5"
                                  : "border-red-500/30 text-red-500 bg-red-500/5"
                              }`}
                            >
                             {asset.status}
                            </span>
                          </div>
                         </td>
                          <td className="p-6">
                            <span className="font-mono text-[11px] text-slate-400">
                              {formatTimestamp(getRowTimestamp(asset))}
                            </span>
                          </td>
                           <td className="p-6 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => handleOpenEdit(asset)}
                              title="Edit Equipment"
                              aria-label={`Edit ${asset.tagNumber}`}
                              className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-blue-500 transition-all shadow-inner"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() =>
                                handleDelete(asset.id, asset.tagNumber)
                              }
                              title="Delete Equipment"
                              aria-label={`Delete ${asset.tagNumber}`}
                              className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-red-500 transition-all shadow-inner"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              {filteredEquipment.length === 0 && (
                <div className="py-20 text-center flex flex-col items-center opacity-40">
                  <AlertTriangle size={40} className="mb-4" />
                  <p className="text-[10px] font-bold uppercase tracking-widest">
                    No assets matching query
                  </p>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-[2.5rem] p-10 shadow-2xl relative max-h-[90vh] overflow-y-auto animate-in zoom-in duration-300">
            <button
              onClick={handleCloseModal}
              className="absolute top-8 right-8 text-slate-500 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
            <h2 className="text-2xl font-bold text-white uppercase tracking-tighter mb-8 flex items-center gap-3">
              <Package className="text-orange-500" />{" "}
              {editingId ? "Modify Equipment" : "Add Equipment"}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* EQUIPMENT TYPE WITH ADD MORE */}
                <div className="space-y-2 min-w-[120%] ">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Equipment 
                  </label>
                  {addingField === "type" ? (
                    <div className="flex gap-2 animate-in  slide-in-from-top-1">
                      <input
                        autoFocus
                        className=" w-full bg-slate-950  border border-orange-500/40 p-4 rounded-2xl text-sm text-white outline-none"
                        placeholder="New type..."
                        value={tempValue}
                        onChange={(e) => setTempValue(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={handleAddCustom}
                        className="bg-orange-600 p-4 rounded-2xl text-white"
                      >
                        <Check size={18} />
                      </button>
                    </div>
                  ) : (
                    <select
                      required
                      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none cursor-pointer"
                      value={newAsset.assetType}
                      onChange={(e) => handleTypeChange(e.target.value)}
                    >
                      <option value="">Select Equipment...</option>
                      {assetTypes.map((t) => (
                        <option key={t.label} value={t.label}>
                          {t.label}
                        </option>
                      ))}
                      <option
                        value="ADD_NEW"
                        className="text-orange-500 font-bold"
                      >
                        + Add More
                      </option>
                    </select>
                  )}
                </div>
              </div>
              <div className="flex flex-1">
                <SetupInput
                  label="Equipment Code"
                  value={newAsset.tagNumber}
                  onChange={(v) => setNewAsset({ ...newAsset, tagNumber: v })}
                  placeholder="e.g. V-101"
                />
                <SetupInput
                  label="Material Spec"
                  value={newAsset.materialSpec}
                  onChange={(v) =>
                    setNewAsset({ ...newAsset, materialSpec: v })
                  }
                  placeholder="ASTM A516"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* PROCESS SERVICE WITH ADD MORE */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Process Service
                  </label>
                  {addingField === "service" ? (
                    <div className="flex gap-2 animate-in slide-in-from-top-1">
                      <input
                        autoFocus
                        className="flex-1 bg-slate-950 border border-orange-500/40 p-4 rounded-2xl text-sm text-white outline-none"
                        placeholder="New service..."
                        value={tempValue}
                        onChange={(e) => setTempValue(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={handleAddCustom}
                        className="bg-orange-600 p-4 rounded-2xl text-white"
                      >
                        <Check size={18} />
                      </button>
                    </div>
                  ) : (
                    <select
                      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                      value={newAsset.service}
                      onChange={(e) =>
                        e.target.value === "ADD_NEW"
                          ? setAddingField("service")
                          : setNewAsset({
                              ...newAsset,
                              service: e.target.value,
                            })
                      }
                    >
                      {services.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      <option
                        value="ADD_NEW"
                        className="text-orange-500 font-bold"
                      >
                        + Add More
                      </option>
                    </select>
                  )}
                </div>

                {/* ASSET STATUS WITH ADD MORE */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Asset Status
                  </label>
                  {addingField === "status" ? (
                    <div className="flex gap-2 animate-in slide-in-from-top-1">
                      <input
                        autoFocus
                        className="flex-1 bg-slate-950 border border-orange-500/40 p-4 rounded-2xl text-sm text-white outline-none"
                        placeholder="New status..."
                        value={tempValue}
                        onChange={(e) => setTempValue(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={handleAddCustom}
                        className="bg-orange-600 p-4 rounded-2xl text-white"
                      >
                        <Check size={18} />
                      </button>
                    </div>
                  ) : (
                    <select
                      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                      value={newAsset.status}
                      onChange={(e) =>
                        e.target.value === "ADD_NEW"
                          ? setAddingField("status")
                          : setNewAsset({ ...newAsset, status: e.target.value })
                      }
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      <option
                        value="ADD_NEW"
                        className="text-orange-500 font-bold"
                      >
                        + Add More
                      </option>
                    </select>
                  )}
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="flex-1 py-4 text-[10px] font-bold uppercase text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-orange-600 py-4 rounded-2xl text-[10px] font-bold uppercase text-white shadow-lg"
                >
                  {isSubmitting
                    ? "Processing..."
                    : editingId
                      ? "Sync Changes"
                      : "Authorize Equipment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const SetupInput = ({ label, value, onChange, placeholder }) => (
  <div className="space-y-2">
    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
      {label}
    </label>
    <input
      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none shadow-inner transition-all"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  </div>
);

export default EquipmentManager;

