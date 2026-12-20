import React, { useState, useEffect, useMemo } from "react";
import { db } from "../../../Auth/firebase";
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
  Check,
  Trash2,
  Edit2,
  Search,
  X,
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import TableQueryControls from "../../../Common/TableQueryControls";
import { toast } from "react-toastify";
import { useConfirmDialog } from "../../../Common/ConfirmDialog";
import { useAuth } from "../../../Auth/AuthContext";
import { groupRowsByOption, TABLE_GROUP_NONE } from "../../../../utils/tableGrouping";
import {
  DEFAULT_INSPECTION_INTERVAL_UNIT,
  DEFAULT_INSPECTION_INTERVAL_VALUE,
  INSPECTION_INTERVAL_UNITS,
} from "../../../../utils/inspectionScheduling";

const InspectionTypeManager = () => {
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
  const [types, setTypes] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [groupBy, setGroupBy] = useState(TABLE_GROUP_NONE);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const { openConfirm, ConfirmDialog } = useConfirmDialog();
  const baseStandardOptions = [
    { title: "API 510", fullName: "Pressure Vessel Inspection Code" },
    { title: "API 570", fullName: "Piping Inspection Code" },
    { title: "API 653", fullName: "Tank Inspection & Repair Code" },
    { title: "API 579", fullName: "Fitness-For-Service (FFS)" },
    { title: "ASME B31.3", fullName: "Process Piping Design" },
    {
      title: "ASME Section VIII",
      fullName: "Rules for Construction of Pressure Vessels",
    },
  ];
  const [standardOptions, setStandardOptions] = useState(baseStandardOptions);
  

  // 2. Track Custom Input State
  const [isAddingStandard, setIsAddingStandard] = useState(false);
  const [customStandard, setCustomStandard] = useState({
    title: "",
    fullName: "",
  });
  // NEW: Dynamic Options State
  const baseCategories = [
    "Static Equipment",
    "Piping Systems",
    "Rotating Equipment",
    "Engineering Evaluation",
  ];
  const [categories, setCategories] = useState(baseCategories);
  const baseDesignCodes = [
    "ASME Section VIII",
    "ASME B31.3",
    "API 650",
    "ASME B31.8",
    "ASME FFS-1",
    "API RP 583"
  ];
  const [designCodes, setDesignCodes] = useState(baseDesignCodes);

  // NEW: UI Toggle States
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isAddingDesignCode, setIsAddingDesignCode] = useState(false);
  const [tempInput, setTempInput] = useState("");

  const [newType, setNewType] = useState({
    title: "",
    fullName: "",
    category: "Static Equipment",
    defaultStandard: "ASME Section VIII",
    defaultIntervalValue: DEFAULT_INSPECTION_INTERVAL_VALUE,
    defaultIntervalUnit: DEFAULT_INSPECTION_INTERVAL_UNIT,
    requiredTechniques: ["Visual"],
  });

  const availableTechniques = [
    "Visual",
    "Ultrasonic Test",
    "Detailed",
    "AUT",
    "MUT",
    "Pulsed Eddy Current",
    "Radiography",
    "Integrity Check",
    "UTM"
    
  ];

  useEffect(() => {
    const q = query(
      collection(db, "inspection_types"),
      orderBy("title", "asc"),
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setTypes(docs);

      const standardMap = new Map();
      baseStandardOptions.forEach((opt) => {
        if (opt?.title) {
          standardMap.set(opt.title.toLowerCase(), opt);
        }
      });
      docs.forEach((item) => {
        if (!item?.title) return;
        const titleKey = item.title.toLowerCase();
        const fullName = item.fullName || "Custom Reference";
        if (!standardMap.has(titleKey)) {
          standardMap.set(titleKey, { title: item.title, fullName });
        }
      });
      setStandardOptions(Array.from(standardMap.values()));

      const categorySet = new Set(
        baseCategories.map((c) => c.toLowerCase()),
      );
      const mergedCategories = [...baseCategories];
      docs.forEach((item) => {
        if (!item?.category) return;
        const key = item.category.toLowerCase();
        if (!categorySet.has(key)) {
          categorySet.add(key);
          mergedCategories.push(item.category);
        }
      });
      setCategories(mergedCategories);

      const codeSet = new Set(baseDesignCodes.map((c) => c.toLowerCase()));
      const mergedCodes = [...baseDesignCodes];
      docs.forEach((item) => {
        if (!item?.defaultStandard) return;
        const key = item.defaultStandard.toLowerCase();
        if (!codeSet.has(key)) {
          codeSet.add(key);
          mergedCodes.push(item.defaultStandard);
        }
      });
      setDesignCodes(mergedCodes);
    });
    return () => unsubscribe();
  }, []);

  

  const handleStandardChange = (e) => {
    if (e.target.value === "ADD_NEW") {
      setIsAddingStandard(true);
      setCustomStandard({ title: "", fullName: "" });
      return;
    }

    const selected = standardOptions.find(
      (opt) => opt.title === e.target.value,
    );
    if (selected) {
      setNewType({
        ...newType,
        title: selected.title,
        fullName: selected.fullName,
      });
    }
  };

  const handleAddCustomStandard = () => {
    const title = customStandard.title.trim().toUpperCase();
    const fullName = customStandard.fullName.trim() || "Custom Reference";

    if (title) {
      const exists = standardOptions.some(
        (opt) => opt.title.toLowerCase() === title.toLowerCase(),
      );
      const newEntry = {
        title,
        fullName,
      };

      if (!exists) {
        setStandardOptions((prev) => [...prev, newEntry]);
      }
      setNewType({
        ...newType,
        title: newEntry.title,
        fullName: newEntry.fullName,
      });

      // Reset and close
      setCustomStandard({ title: "", fullName: "" });
      setIsAddingStandard(false);
      toast.success("New standard added to the current session.");
    }
  };

  const handleToggleTechnique = (tech) => {
    const current = newType.requiredTechniques;
    setNewType({
      ...newType,
      requiredTechniques: current.includes(tech)
        ? current.filter((t) => t !== tech)
        : [...current, tech],
    });
  };

  const handleEditOpen = (type) => {
    setEditingId(type.id);
    setNewType(type);
    setIsAddingStandard(false);
    setIsAddingCategory(false);
    setIsAddingDesignCode(false);
    setTempInput("");
    setCustomStandard({ title: "", fullName: "" });
    setIsModalOpen(true);
  };

  const handleDelete = async (typeId, name) => {
    const confirmed = await openConfirm({
      title: "Delete Inspection Standard",
      message: `CRITICAL: Delete ${name} from inspection standards?`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteDoc(doc(db, "inspection_types", typeId));
      toast.success("Standard deleted.");
    } catch (err) {
      toast.error("Unable to delete the standard.");
    }
  };

  const commitPendingAdditions = () => {
    let updatedType = { ...newType };

    if (isAddingStandard) {
      const title = customStandard.title.trim().toUpperCase();
      const fullName = customStandard.fullName.trim() || "Custom Reference";
      if (title) {
        const exists = standardOptions.some(
          (opt) => opt.title.toLowerCase() === title.toLowerCase(),
        );
        const newEntry = { title, fullName };
        if (!exists) {
          setStandardOptions((prev) => [...prev, newEntry]);
        }
        updatedType = {
          ...updatedType,
          title: newEntry.title,
          fullName: newEntry.fullName,
        };
      }
      setCustomStandard({ title: "", fullName: "" });
      setIsAddingStandard(false);
    }

    const pendingValue = tempInput.trim();
    if (pendingValue) {
      if (isAddingCategory) {
        const exists = categories.some(
          (opt) => opt.toLowerCase() === pendingValue.toLowerCase(),
        );
        if (!exists) {
          setCategories((prev) => [...prev, pendingValue]);
        }
        updatedType = { ...updatedType, category: pendingValue };
      } else if (isAddingDesignCode) {
        const exists = designCodes.some(
          (opt) => opt.toLowerCase() === pendingValue.toLowerCase(),
        );
        if (!exists) {
          setDesignCodes((prev) => [...prev, pendingValue]);
        }
        updatedType = { ...updatedType, defaultStandard: pendingValue };
      }
    }

    if (isAddingCategory || isAddingDesignCode) {
      setIsAddingCategory(false);
      setIsAddingDesignCode(false);
      setTempInput("");
    }

    setNewType(updatedType);
    return updatedType;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const resolvedType = commitPendingAdditions();
    setIsSubmitting(true);
    try {
      if (editingId) {
        const { id, createdAt, updatedAt, ...typePayload } = resolvedType;
        await updateDoc(doc(db, "inspection_types", editingId), {
          ...typePayload,
          updatedAt: serverTimestamp(),
        });
        toast.success("Standard updated successfully.");
      } else {
        await addDoc(collection(db, "inspection_types"), {
          ...resolvedType,
          createdBy: user?.email || "system@local",
          createdAt: serverTimestamp(),
        });
        toast.success("New standard registered.");
      }
      handleCloseModal();
    } catch (err) {
      toast.error("Unable to save the standard.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setIsAddingStandard(false);
    setIsAddingCategory(false);
    setIsAddingDesignCode(false);
    setTempInput("");
    setCustomStandard({ title: "", fullName: "" });
    setNewType({
      title: "",
      fullName: "",
      category: "Static Equipment",
      defaultStandard: "ASME Section VIII",
      defaultIntervalValue: DEFAULT_INSPECTION_INTERVAL_VALUE,
      defaultIntervalUnit: DEFAULT_INSPECTION_INTERVAL_UNIT,
      requiredTechniques: ["Visual"],
    });
  };
  const AddMoreDropdown = ({
    label,
    value,
    options,
    onSelect,
    isAdding,
    setIsAdding,
    fieldKey,
  }) => (
    <div className="space-y-2">
      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
        {label}
      </label>
      {!isAdding ? (
        <select
          className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white outline-none focus:border-orange-500 cursor-pointer"
          value={value}
          onChange={(e) => {
            if (e.target.value === "ADD_NEW") {
              setIsAdding(true);
            } else {
              onSelect(e.target.value);
            }
          }}
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
          <option value="ADD_NEW" className="text-orange-500 font-bold">
            + Add Custom {label}
          </option>
        </select>
      ) : (
        <div className="flex gap-2 animate-in slide-in-from-top-1 duration-200">
          <input
            autoFocus
            className="flex-1 bg-slate-950 border border-orange-500/40 p-4 rounded-2xl text-sm text-white outline-none"
            placeholder={`New ${label}...`}
            value={tempInput}
            onChange={(e) => setTempInput(e.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              const normalizedValue = tempInput.trim();
              if (normalizedValue) {
                if (fieldKey === "cat") {
                  const exists = categories.some(
                    (opt) => opt.toLowerCase() === normalizedValue.toLowerCase(),
                  );
                  if (!exists) {
                    setCategories((prev) => [...prev, normalizedValue]);
                  }
                } else {
                  const exists = designCodes.some(
                    (opt) => opt.toLowerCase() === normalizedValue.toLowerCase(),
                  );
                  if (!exists) {
                    setDesignCodes((prev) => [...prev, normalizedValue]);
                  }
                }
                onSelect(normalizedValue);
              }
              setTempInput("");
              setIsAdding(false);
            }}
            className="bg-orange-600 p-4 rounded-2xl text-white hover:bg-orange-500 transition-all"
          >
            <Check size={18} />
          </button>
        </div>
      )}
    </div>
  );

  const filteredTypes = useMemo(() => {
    const term = searchTerm.toLowerCase();

    return types
      .filter((type) => {
        const matchesSearch =
          String(type.title || "").toLowerCase().includes(term) ||
          String(type.fullName || "").toLowerCase().includes(term);
        const matchesCategory =
          categoryFilter === "all" ||
          String(type.category || "").toLowerCase() === categoryFilter;

        return matchesSearch && matchesCategory;
      })
      .sort(
        (a, b) => toMillis(getRowTimestamp(b)) - toMillis(getRowTimestamp(a)),
      );
  }, [types, searchTerm, categoryFilter]);

  const groupedTypes = useMemo(
    () =>
      groupRowsByOption(filteredTypes, groupBy, [
        {
          value: "category",
          label: "Category",
          getValue: (type) => type.category,
          emptyLabel: "Unassigned Category",
        },
        {
          value: "standard",
          label: "Default Standard",
          getValue: (type) => type.defaultStandard,
          emptyLabel: "No Standard",
        },
      ]),
    [filteredTypes, groupBy],
  );
  const serialNumbers = useMemo(
    () => new Map(filteredTypes.map((type, index) => [type.id, index + 1])),
    [filteredTypes],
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
  const getCreatedByLabel = (type) =>
    type?.createdBy || type?.userEmail || type?.createdByUserName || "System";

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      <AdminNavbar />
      {ConfirmDialog}
      <div className="flex flex-1">
        <AdminSidebar />
        <main className="flex-1 ml-16 lg:ml-64 p-4 sm:p-6 lg:p-8 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-slate-900/50 via-slate-950 to-slate-950">
          <div className="max-w-7xl mx-auto">
            <header className="flex flex-col xl:flex-row xl:items-center justify-between mb-10 gap-6">
              <div>
                <h1 className="text-3xl font-bold uppercase tracking-tighter text-white">
                  Inspection Types
                </h1>
                <p className="text-slate-500 text-[10px] font-bold uppercase tracking-[0.3em] mt-2">
                  Configuration Hub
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
                    placeholder="Search Protocols..."
                    className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl py-3.5 pl-12 pr-4 text-xs focus:border-orange-500 outline-none transition-all shadow-inner"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => setIsModalOpen(true)}
                  title="Add Inspection Type"
                  aria-label="Add Inspection Type"
                  className="bg-orange-600 hover:bg-orange-700 text-white px-6 py-3.5 rounded-2xl font-bold uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all"
                >
                  <Plus size={16} /> Add Inspection Type
                </button>
              </div>
            </header>

            {/* TABULAR INTERFACE */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] overflow-hidden backdrop-blur-md shadow-2xl">
              <TableQueryControls
                filters={[
                  {
                    key: "category",
                    label: "Category Filter",
                    value: categoryFilter,
                    onChange: setCategoryFilter,
                    options: [
                      { value: "all", label: "All Categories" },
                      ...categories.map((category) => ({
                        value: category.toLowerCase(),
                        label: category,
                      })),
                    ],
                  },
                ]}
                groupBy={groupBy}
                onGroupByChange={setGroupBy}
                groupOptions={[
                  { value: TABLE_GROUP_NONE, label: "No Grouping" },
                  { value: "category", label: "Category" },
                  { value: "standard", label: "Default Standard" },
                ]}
              />
              <div className="table-scroll-region max-h-[calc(100vh-22rem)] min-h-[340px] overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-20 bg-slate-950 shadow-sm shadow-black/50">
                    <tr className="border-b border-slate-800 bg-slate-950">
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        S/N
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Code
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Full Description
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Category
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Inspection Type
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Interval
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Added By
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Date Added
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {groupedTypes.map((group) => (
                      <React.Fragment key={group.key}>
                        {groupBy !== TABLE_GROUP_NONE ? (
                          <tr className="bg-slate-950/80">
                            <td
                              colSpan="9"
                              className="px-6 py-3 text-[10px] font-black uppercase tracking-[0.22em] text-orange-400"
                            >
                              {group.label} ({group.items.length})
                            </td>
                          </tr>
                        ) : null}
                        {group.items.map((type) => (
                          <tr
                             key={type.id}
                             className="group hover:bg-white/5 transition-colors"
                           >
                        <td className="p-6 font-black text-slate-500">
                          {serialNumbers.get(type.id)}
                        </td>
                        <td className="p-6">
                          <span className="text-sm font-bold text-white uppercase group-hover:text-orange-500 transition-colors">
                            {type.title}
                          </span>
                        </td>
                        <td className="p-6">
                          <p className="text-xs font-medium text-slate-400">
                            {type.fullName}
                          </p>
                          <p className="text-[8px] font-bold text-slate-600 uppercase mt-1">
                            Ref: {type.defaultStandard}
                          </p>
                        </td>
                        <td className="p-6">
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-800 px-2 py-1 rounded">
                            {type.category}
                          </span>
                        </td>
                        <td className="p-6">
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-800 px-2 py-1 rounded">
                            {type.requiredTechniques}
                          </span>
                        </td>
                        <td className="p-6">
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-800 px-2 py-1 rounded">
                            {type.defaultIntervalValue || DEFAULT_INSPECTION_INTERVAL_VALUE}{" "}
                            {type.defaultIntervalUnit || DEFAULT_INSPECTION_INTERVAL_UNIT}
                          </span>
                        </td>
                        <td className="p-6">
                          <span className="text-[11px] font-medium text-slate-400">
                            {getCreatedByLabel(type)}
                          </span>
                        </td>
                        <td className="p-6">
                          <span className="font-mono text-[11px] text-slate-400">
                            {formatTimestamp(getRowTimestamp(type))}
                          </span>
                        </td>
                        <td className="p-6 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => handleEditOpen(type)}
                              title="Edit Inspection Type"
                              aria-label={`Edit ${type.title}`}
                              className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-blue-500 transition-all shadow-inner"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => handleDelete(type.id, type.title)}
                              title="Delete Inspection Type"
                              aria-label={`Delete ${type.title}`}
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
            </div>
          </div>
        </main>
      </div>

      {/* MODAL SECTION WITH DROPDOWNS */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-[80%] rounded-[2.5rem] p-10 shadow-2xl relative max-h-[90vh] overflow-y-auto animate-in zoom-in duration-300">
            <button
              onClick={handleCloseModal}
              className="absolute top-8 right-8 text-slate-500 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
            <h2 className="text-2xl font-bold text-white uppercase tracking-tighter mb-8">
              {editingId ? "Modify Protocol" : "Register Protocol"}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Standard Title Dropdown */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                  Regulatory Standard
                </label>
                {!isAddingStandard ? (
                  <select
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all"
                    value={newType.title}
                    onChange={handleStandardChange}
                    required
                  >
                    <option value="" disabled>
                      Select Code (e.g. API 510)...
                    </option>
                    {standardOptions.map((opt) => (
                      <option key={opt.title} value={opt.title}>
                        {opt.title}
                      </option>
                    ))}
                    <option
                      value="ADD_NEW"
                      className="text-orange-500 font-bold"
                    >
                      + Add New Standard Code
                    </option>
                  </select>
                ) : (
                  <div className="space-y-3 p-4 bg-slate-950/50 border border-orange-500/30 rounded-2xl animate-in slide-in-from-top-2">
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        className="flex-1 bg-slate-950 border border-slate-800 p-3 rounded-xl text-sm text-white outline-none focus:border-orange-500"
                        placeholder="Code (e.g. API 510)"
                        value={customStandard.title}
                        onChange={(e) =>
                          setCustomStandard({
                            ...customStandard,
                            title: e.target.value,
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomStandard}
                        className="bg-orange-600 p-3 rounded-xl text-white hover:bg-orange-500"
                      >
                        <Check size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAddingStandard(false)}
                        className="bg-slate-800 p-3 rounded-xl text-slate-400 hover:text-white"
                      >
                        <X size={18} />
                      </button>
                    </div>
                    <input
                      className="w-full bg-slate-950 border border-slate-800 p-3 rounded-xl text-sm text-white outline-none focus:border-orange-500"
                      placeholder="Full Description (e.g. Pressure Vessel Code)"
                      value={customStandard.fullName}
                      onChange={(e) =>
                        setCustomStandard({
                          ...customStandard,
                          fullName: e.target.value,
                        })
                      }
                    />
                  </div>
                )}
              </div>

              {/* Full Reference Name (Auto-filled / Read Only) */}
              {!isAddingStandard && (
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Full Reference Name
                  </label>
                  <input
                    readOnly
                    className="w-full bg-slate-900/50 border border-slate-800 p-4 rounded-2xl text-sm text-slate-400 outline-none cursor-not-allowed"
                    value={newType.fullName}
                    placeholder="Auto-fills based on selection"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Category with Add More */}
                <AddMoreDropdown
                  label="Category"
                  value={newType.category}
                  options={categories}
                  isAdding={isAddingCategory}
                  setIsAdding={setIsAddingCategory}
                  fieldKey="cat"
                  onSelect={(val) => setNewType({ ...newType, category: val })}
                />

                {/* Design Code Dropdown */}
                {/* Design Code with Add More */}
                <AddMoreDropdown
                  label="Design Code"
                  value={newType.defaultStandard}
                  options={designCodes}
                  isAdding={isAddingDesignCode}
                  setIsAdding={setIsAddingDesignCode}
                  fieldKey="code"
                  onSelect={(vac) =>
                    setNewType({ ...newType, defaultStandard: vac })
                  }
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Default Inspection Frequency
                  </label>
                  <input
                    type="number"
                    min="1"
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white outline-none focus:border-orange-500"
                    value={newType.defaultIntervalValue}
                    onChange={(e) =>
                      setNewType({
                        ...newType,
                        defaultIntervalValue: Number(e.target.value) || 1,
                      })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Default Interval Unit
                  </label>
                  <select
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white outline-none focus:border-orange-500"
                    value={newType.defaultIntervalUnit}
                    onChange={(e) =>
                      setNewType({
                        ...newType,
                        defaultIntervalUnit: e.target.value,
                      })
                    }
                  >
                    {INSPECTION_INTERVAL_UNITS.map((unit) => (
                      <option key={unit.value} value={unit.value}>
                        {unit.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Multi-Select Techniques Section */}
              <div className="space-y-3">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                  Included NDE Techniques
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableTechniques.map((tech) => (
                    <button
                      key={tech}
                      type="button"
                      onClick={() => handleToggleTechnique(tech)}
                      className={`px-3 py-2 rounded-xl text-[9px] font-bold uppercase transition-all border ${
                        newType.requiredTechniques.includes(tech)
                          ? "bg-orange-600 border-orange-500 text-white"
                          : "bg-slate-950 border-slate-800 text-slate-500"
                      }`}
                    >
                      {tech}
                    </button>
                    
                  ))}
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="flex-1 py-4 text-[10px] font-bold uppercase text-slate-500 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-orange-600 py-4 rounded-2xl text-[10px] font-bold uppercase text-white shadow-lg hover:bg-orange-700 transition-all shadow-orange-900/20"
                >
                  {isSubmitting
                    ? "Syncing..."
                    : editingId
                      ? "Update Standard"
                      : "Authorize Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InspectionTypeManager;
