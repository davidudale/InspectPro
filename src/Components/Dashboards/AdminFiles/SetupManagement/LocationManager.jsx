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
  MapPin,
  Navigation,
  Plus,
  Trash2,
  Edit2,
  Search,
  X,
  Building2,
  Camera,
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import TableQueryControls from "../../../Common/TableQueryControls";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../../utils/toast";
import { useConfirmDialog } from "../../../Common/ConfirmDialog";
import { groupRowsByOption, TABLE_GROUP_NONE } from "../../../../utils/tableGrouping";

const LocationManager = () => {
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
  const formatRowTimestamp = (row) => {
    const value = toMillis(getRowTimestamp(row));
    return value ? new Date(value).toLocaleString() : "---";
  };
  const [locations, setLocations] = useState([]);
  const [clients, setClients] = useState([]); // Master Client Location
  const [searchTerm, setSearchTerm] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [groupBy, setGroupBy] = useState(TABLE_GROUP_NONE);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isCustom, setIsCustom] = useState(false);
  const [customValue, setCustomValue] = useState("");
  const [options, setOptions] = useState([
    "Offshore Platform",
    "Refinery",
    "Tank Farm",
    "Pipeline Section",
  ]);

  const [newLocation, setNewLocation] = useState({
    name: "",
    region: "",
    coordinates: "",
    description: "",
    type: "",
    logo: "",
    clientId: "", // Foreign Key to Clients collection
    clientName: "", // Cached for display performance
  });
  const { openConfirm, ConfirmDialog } = useConfirmDialog();

  useEffect(() => {
    // 1. Sync Facility Data
    const qLocs = query(collection(db, "locations"), orderBy("name", "asc"));
    const unsubLocs = onSnapshot(qLocs, (snapshot) => {
      const nextLocations = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setLocations(nextLocations);
      const typeSet = new Set(
        nextLocations
          .map((loc) => (loc.type || "").trim())
          .filter(Boolean),
      );
      setOptions((prev) => {
        const base = [
          "Offshore Platform",
          "Refinery",
          "Tank Farm",
          "Pipeline Section",
        ];
        const merged = [...base, ...Array.from(typeSet)];
        return Array.from(new Set(merged));
      });
    });

    // 2. Sync Client Location for Linking
    const qClients = query(collection(db, "clients"), orderBy("name", "asc"));
    const unsubClients = onSnapshot(qClients, (snapshot) => {
      setClients(
        snapshot.docs.map((doc) => ({ id: doc.id, name: doc.data().name })),
      );
    });

    return () => {
      unsubLocs();
      unsubClients();
    };
  }, []);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "inspectpro");

    try {
      const res = await fetch(
        "https://api.cloudinary.com/v1_1/dsgzpl0xt/image/upload",
        {
          method: "POST",
          body: formData,
        },
      );
      const data = await res.json();
      if (!res.ok || !data?.secure_url) {
        throw new Error(data?.error?.message || "Upload failed");
      }
      setNewLocation((prev) => ({ ...prev, logo: data.secure_url }));
      toast.success("Location logo uploaded.");
    } catch (err) {
      toast.error(
        getToastErrorMessage(err, "Unable to upload the location logo."),
      );
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleEditOpen = (loc) => {
    setEditingId(loc.id);
    setNewLocation({
      ...loc,
      logo: loc.logo || "",
    });
    setIsCustom(false);
    setCustomValue("");
    setIsModalOpen(true);
  };

  const handleDelete = async (locationId, name) => {
    const confirmed = await openConfirm({
      title: "Delete Facility",
      message: `CRITICAL: Delete ${name} from Facility Location?`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteDoc(doc(db, "locations", locationId));
      toast.success("Facility deleted.");
    } catch (err) {
      toast.error("Unable to delete the facility.");
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!newLocation.clientId)
      return toast.warn("Please assign the facility to a client.");

    setIsSubmitting(true);
    try {
      if (isCustom) {
        const normalizedValue = customValue.trim();
        if (normalizedValue) {
          const exists = options.some(
            (opt) => opt.toLowerCase() === normalizedValue.toLowerCase(),
          );
          if (!exists) {
            setOptions((prev) => [...prev, normalizedValue]);
          }
          setNewLocation((prev) => ({ ...prev, type: normalizedValue }));
          setCustomValue("");
          setIsCustom(false);
        }
      }
      if (editingId) {
        const { id, createdAt, updatedAt, ...locationPayload } = newLocation;
        await updateDoc(doc(db, "locations", editingId), {
          ...locationPayload,
          logo: locationPayload.logo || "",
          updatedAt: serverTimestamp(),
        });
        toast.success("Facility updated.");
      } else {
        await addDoc(collection(db, "locations"), {
          ...newLocation,
          logo: newLocation.logo || "",
          createdAt: serverTimestamp(),
        });
        toast.success("Facility created and linked to the client.");
      }
      closeModal();
    } catch (err) {
      toast.error(getToastErrorMessage(err, "Unable to save the facility."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setIsCustom(false);
    setCustomValue("");
    setNewLocation({
      name: "",
      region: "",
      coordinates: "",
      description: "",
      type: "Offshore Platform",
      logo: "",
      clientId: "",
      clientName: "",
    });
  };

  const filteredLocations = useMemo(() => {
    const term = searchTerm.toLowerCase();

    return locations
      .filter((location) => {
        const matchesSearch =
          String(location.name || "").toLowerCase().includes(term) ||
          String(location.clientName || "").toLowerCase().includes(term) ||
          String(location.region || "").toLowerCase().includes(term);
        const matchesClient =
          clientFilter === "all" ||
          String(location.clientName || "").toLowerCase() === clientFilter;

        return matchesSearch && matchesClient;
      })
      .sort(
        (a, b) => toMillis(getRowTimestamp(b)) - toMillis(getRowTimestamp(a)),
      );
  }, [locations, searchTerm, clientFilter]);

  const groupedLocations = useMemo(
    () =>
      groupRowsByOption(filteredLocations, groupBy, [
        {
          value: "client",
          label: "Client",
          getValue: (location) => location.clientName,
          emptyLabel: "Unassigned Client",
        },
        {
          value: "region",
          label: "Region",
          getValue: (location) => location.region,
          emptyLabel: "Unassigned Region",
        },
      ]),
    [filteredLocations, groupBy],
  );

  const clientOptions = useMemo(
    () =>
      Array.from(
        new Set(locations.map((location) => location.clientName).filter(Boolean)),
      ).sort(),
    [locations],
  );

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      <AdminNavbar />
      {ConfirmDialog}
      <div className="flex flex-1">
        <AdminSidebar />
        <main className="flex-1 ml-16 lg:ml-64 p-4 sm:p-6 lg:p-8 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-slate-900/50 via-slate-950 to-slate-950">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between mb-10 gap-6">
              <div>
                <h1 className="text-3xl font-bold uppercase tracking-tighter text-white">
                  Facility Location
                </h1>
                <p className="text-slate-500 text-[10px] font-bold uppercase tracking-[0.3em] mt-2">
                  Clients Infrastructure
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
                    placeholder="Search by Facility, Client or Region..."
                    className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl py-3.5 pl-12 pr-4 text-xs focus:border-orange-500 outline-none transition-all backdrop-blur-sm"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => setIsModalOpen(true)}
                  title="Add Facility"
                  aria-label="Add Facility"
                  className="bg-orange-600 hover:bg-orange-700 text-white px-6 py-3.5 rounded-2xl font-bold uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 shadow-lg active:scale-95"
                >
                  <Plus size={16} /> Register Clients Facility
                </button>
              </div>
            </div>

            <div className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] overflow-hidden backdrop-blur-md shadow-2xl">
              <TableQueryControls
                filters={[
                  {
                    key: "client",
                    label: "Client Filter",
                    value: clientFilter,
                    onChange: setClientFilter,
                    options: [
                      { value: "all", label: "All Clients" },
                      ...clientOptions.map((clientName) => ({
                        value: clientName.toLowerCase(),
                        label: clientName,
                      })),
                    ],
                  },
                ]}
                groupBy={groupBy}
                onGroupByChange={setGroupBy}
                groupOptions={[
                  { value: TABLE_GROUP_NONE, label: "No Grouping" },
                  { value: "client", label: "Client" },
                  { value: "region", label: "Region" },
                ]}
              />
              <div className="table-scroll-region max-h-[calc(100vh-22rem)] min-h-[340px] overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-20 bg-slate-950 shadow-sm shadow-black/50">
                    <tr className="border-b border-slate-800 bg-slate-950">
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Facility Identity
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Location Image
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Clients
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Region
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Coordinates
                      </th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Date Created
                      </th>
                      
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {groupedLocations.map((group) => (
                      <React.Fragment key={group.key}>
                        {groupBy !== TABLE_GROUP_NONE ? (
                          <tr className="bg-slate-950/80">
                            <td
                              colSpan="7"
                              className="px-6 py-3 text-[10px] font-black uppercase tracking-[0.22em] text-orange-400"
                            >
                              {group.label} ({group.items.length})
                            </td>
                          </tr>
                        ) : null}
                        {group.items.map((loc) => (
                          <tr
                            key={loc.id}
                            className="group hover:bg-white/5 transition-colors"
                          >
                        <td className="p-6">
                          <div className="flex items-center gap-4">
                            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-orange-500 shadow-inner">
                              <MapPin size={18} />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-white uppercase tracking-tight">
                                {loc.name}
                              </p>
                              <p className="text-[9px] text-slate-500 font-bold uppercase">
                                {loc.type}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="p-6">
                          <div className="w-12 h-12 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-center overflow-hidden shadow-inner">
                            {loc.logo ? (
                              <img
                                src={loc.logo}
                                className="w-full h-full object-contain p-1.5"
                                alt={`${loc.name || "Facility"} logo`}
                              />
                            ) : (
                              <Camera size={16} className="text-slate-600" />
                            )}
                          </div>
                        </td>
                        <td className="p-6">
                          <div className="flex items-center gap-2">
                            <Building2 size={12} className="text-slate-600" />
                            <span className="text-[10px] font-bold text-orange-500 uppercase tracking-widest">
                              {loc.clientName || "Unassigned"}
                            </span>
                          </div>
                        </td>
                        <td className="p-6">
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-orange-500/5 px-2 py-1 rounded border border-orange-500/10">
                            {loc.region}
                          </span>
                        </td>
                        <td className="p-6">
                          <div className="flex items-center gap-2 text-slate-400 font-mono text-[10px]">
                            <Navigation size={12} className="text-slate-600" />
                            {loc.coordinates || "No GPS Link"}
                          </div>
                        </td>
                        <td className="p-6 text-xs text-slate-400 whitespace-nowrap">
                          {formatRowTimestamp(loc)}
                        </td>
                        <td className="p-6 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => handleEditOpen(loc)}
                              title="Edit Facility"
                              aria-label={`Edit ${loc.name}`}
                              className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-blue-500 transition-all shadow-inner"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => handleDelete(loc.id, loc.name)}
                              title="Delete Facility"
                              aria-label={`Delete ${loc.name}`}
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

      {/* Linked Registration Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-[2.5rem] p-10 shadow-2xl relative max-h-[90vh] overflow-y-auto animate-in zoom-in duration-300">
            <button
              onClick={closeModal}
              className="absolute top-8 right-8 text-slate-500 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
            <h2 className="text-2xl font-bold text-white uppercase tracking-tighter mb-8">
              Facility Mapping
            </h2>
            <form onSubmit={handleFormSubmit} className="space-y-6">
              <div className="flex flex-col items-center gap-3 p-6 border-2 border-dashed border-slate-800 rounded-3xl bg-slate-950/50">
                <label className="cursor-pointer group relative flex flex-col items-center">
                  <div className="w-24 h-24 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center overflow-hidden transition-all group-hover:border-orange-500/50 shadow-inner">
                    {newLocation.logo ? (
                      <img
                        src={newLocation.logo}
                        className="w-full h-full object-contain p-2"
                        alt="Location logo preview"
                      />
                    ) : (
                      <Camera
                        className={
                          isUploading
                            ? "animate-pulse text-orange-500"
                            : "text-slate-700"
                        }
                        size={32}
                      />
                    )}
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    onChange={handleLogoUpload}
                    accept="image/*"
                    disabled={isUploading}
                  />
                  <span className="text-[9px] font-bold text-slate-500 uppercase mt-2 tracking-widest group-hover:text-orange-500 transition-colors">
                    {isUploading ? "Uploading Logo..." : "Location Logo"}
                  </span>
                </label>
                {newLocation.logo && (
                  <button
                    type="button"
                    onClick={() =>
                      setNewLocation((prev) => ({ ...prev, logo: "" }))
                    }
                    className="text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-red-400 transition-colors"
                  >
                    Remove Logo
                  </button>
                )}
              </div>

              {/* CLIENT SELECTOR (THE LINK) */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 flex items-center gap-2">
                  <Building2 size={12} className="text-orange-500" /> Assign to
                  Client
                </label>
                <select
                  required
                  className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none appearance-none cursor-pointer"
                  value={newLocation.clientId}
                  onChange={(e) => {
                    const selected = clients.find(
                      (c) => c.id === e.target.value,
                    );
                    if (!selected) {
                      setNewLocation({
                        ...newLocation,
                        clientId: "",
                        clientName: "",
                      });
                      return;
                    }
                    setNewLocation({
                      ...newLocation,
                      clientId: selected.id,
                      clientName: selected.name,
                    });
                  }}
                >
                  <option value="">Select Client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Facility Name
                  </label>
                  <input
                    required
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                    value={newLocation.name}
                    onChange={(e) =>
                      setNewLocation({ ...newLocation, name: e.target.value })
                    }
                    placeholder="e.g. Platform Alpha"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Facility Type
                  </label>

                  {!isCustom ? (
                    /* Standard Dropdown View */
                    <select
                      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all"
                      value={newLocation.type}
                      onChange={(e) => {
                        if (e.target.value === "+ Add More") {
                          setIsCustom(true);
                        } else {
                          setNewLocation({
                            ...newLocation,
                            type: e.target.value,
                          });
                        }
                      }}
                    >
                      <option value="" disabled>
                        Select Facility Type...
                      </option>
                      {options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      <option className="text-orange-500 font-bold">
                        + Add More
                      </option>
                    </select>
                  ) : (
                    /* Inline Add More View */
                    <div className="flex gap-2 animate-in slide-in-from-top-1 duration-200">
                      <input
                        autoFocus
                        type="text"
                        className="flex-1 bg-slate-950 border border-orange-500/50 p-4 rounded-2xl text-sm text-white outline-none"
                        placeholder="Type new facility type..."
                        value={customValue}
                        onChange={(e) => setCustomValue(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const normalizedValue = customValue.trim();
                          if (normalizedValue) {
                            const exists = options.some(
                              (opt) => opt.toLowerCase() === normalizedValue.toLowerCase(),
                            );
                            if (!exists) {
                              setOptions((prev) => [...prev, normalizedValue]);
                            }
                            setNewLocation({
                              ...newLocation,
                              type: normalizedValue,
                            });
                            setCustomValue("");
                            setIsCustom(false);
                          } else {
                            setIsCustom(false);
                          }
                        }}
                        className="bg-orange-600 px-1 rounded-2xl text-white font-black text-[8px] capitalize tracking-widest hover:bg-orange-500 transition-colors shadow-lg shadow-orange-900/20"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    Region
                  </label>
                  <input
                    required
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                    value={newLocation.region}
                    onChange={(e) =>
                      setNewLocation({ ...newLocation, region: e.target.value })
                    }
                    placeholder="e.g. Niger Delta"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                    GPS Coordinates
                  </label>
                  <input
                    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none"
                    value={newLocation.coordinates}
                    onChange={(e) =>
                      setNewLocation({
                        ...newLocation,
                        coordinates: e.target.value,
                      })
                    }
                    placeholder="4.8156Â° N, 7.0498Â° E"
                  />
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 py-4 text-[10px] font-bold uppercase text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading || isSubmitting}
                  className="flex-1 bg-orange-600 py-4 rounded-2xl text-[10px] font-bold uppercase text-white shadow-lg shadow-orange-900/20 transition-all disabled:opacity-50"
                >
                  {isUploading
                    ? "Uploading..."
                    : isSubmitting
                      ? "Linking..."
                      : editingId
                        ? "Update Data"
                        : "Authorize Facility Mapping"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LocationManager;

