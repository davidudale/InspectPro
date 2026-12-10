import React, { useState, useEffect, useMemo } from "react";
import { db } from "../../../Auth/firebase";
import { 
  collection, onSnapshot, query, addDoc, getDocs,
  serverTimestamp, updateDoc, deleteDoc, doc, where, orderBy
} from "firebase/firestore";
import { 
  Building2, Mail, Phone, Plus, Camera,
  Search, Edit2, Trash2, X, MapPin
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import TableQueryControls from "../../../Common/TableQueryControls";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../../utils/toast";
import { useAuth } from "../../../Auth/AuthContext";
import { useConfirmDialog } from "../../../Common/ConfirmDialog";
import { groupRowsByOption, TABLE_GROUP_NONE } from "../../../../utils/tableGrouping";

const ClientManager = () => {
  const EMPTY_CLIENT = {
    name: "",
    industry: "Oil & Gas",
    email: "",
    phone: "",
    website: "",
    logo: "",
    address: "",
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
    row?.updatedAt || row?.createdAt || row?.timestamp || 0;
  const { user } = useAuth();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [industryFilter, setIndustryFilter] = useState("all");
  const [groupBy, setGroupBy] = useState(TABLE_GROUP_NONE);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingId, setEditingId] = useState(null); 
  const { openConfirm, ConfirmDialog } = useConfirmDialog();
  
  const [newClient, setNewClient] = useState(EMPTY_CLIENT);

  useEffect(() => {
    const q = query(collection(db, "clients"), orderBy("name", "asc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setClients(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "inspectpro");

    try {
      const res = await fetch(`https://api.cloudinary.com/v1_1/dsgzpl0xt/image/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.secure_url) {
        throw new Error(data?.error?.message || "Upload failed");
      }
      setNewClient({ ...newClient, logo: data.secure_url });
      toast.success("Client logo uploaded.");
    } catch (err) {
      toast.error(getToastErrorMessage(err, "Unable to upload the client logo."));
    } finally {
      setIsUploading(false);
    }
  };

  const handleEditOpen = (client) => {
    setEditingId(client.id);
    setNewClient({
      name: client.name || "",
      industry: client.industry || "Oil & Gas",
      email: client.email || "",
      phone: client.phone || "",
      website: client.website || "",
      logo: client.logo || "",
      address: client.address || "",
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (clientId, name) => {
    try {
      const [linkedLocations, linkedProjects] = await Promise.all([
        getDocs(query(collection(db, "locations"), where("clientId", "==", clientId))),
        getDocs(query(collection(db, "projects"), where("clientId", "==", clientId))),
      ]);

      if (!linkedLocations.empty || !linkedProjects.empty) {
        const blockers = [];
        if (!linkedLocations.empty) blockers.push(`${linkedLocations.size} linked location(s)`);
        if (!linkedProjects.empty) blockers.push(`${linkedProjects.size} linked project(s)`);
        toast.error(`This client cannot be deleted because ${blockers.join(" and ")} still reference it.`);
        return;
      }
    } catch (err) {
      toast.error(getToastErrorMessage(err, "Unable to verify client references."));
      return;
    }

    const confirmed = await openConfirm({
      title: "Delete Client",
      message: `CRITICAL: Delete ${name} from Enterprise Portfolio?`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteDoc(doc(db, "clients", clientId));
      await addDoc(collection(db, "activity_logs"), {
        message: `Client Deleted: ${name}`,
        target: clientId,
        userEmail: user?.email || "system@local",
        type: "warning",
        timestamp: serverTimestamp(),
      });
      toast.success("Client deleted.");
    } catch (err) {
      toast.error(getToastErrorMessage(err, "Unable to delete the client."));
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const clientPayload = {
        name: newClient.name.trim(),
        industry: newClient.industry,
        email: newClient.email.trim(),
        phone: newClient.phone.trim(),
        website: newClient.website.trim(),
        logo: newClient.logo,
        address: newClient.address.trim(),
      };

      if (editingId) {
        await updateDoc(doc(db, "clients", editingId), {
          ...clientPayload,
          updatedAt: serverTimestamp()
        });
        await addDoc(collection(db, "activity_logs"), {
          message: `Client Updated: ${clientPayload.name}`,
          target: editingId,
          userEmail: user?.email || "system@local",
          type: "info",
          timestamp: serverTimestamp(),
        });
        toast.success("Client profile updated.");
      } else {
        await addDoc(collection(db, "clients"), {
          ...clientPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, "activity_logs"), {
          message: `Client Added: ${clientPayload.name}`,
          target: "",
          userEmail: user?.email || "system@local",
          type: "info",
          timestamp: serverTimestamp(),
        });
        toast.success("Client created. You can continue to location mapping.");
      }
      closeModal();
    } catch (err) {
      toast.error(getToastErrorMessage(err, "Unable to save the client profile."));
    } finally {
      setIsSaving(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setNewClient(EMPTY_CLIENT);
  };

  const filteredClients = useMemo(() => {
    const term = searchTerm.toLowerCase();

    return clients
      .filter((client) => {
        const matchesSearch =
          String(client.name || "").toLowerCase().includes(term) ||
          String(client.industry || "").toLowerCase().includes(term) ||
          String(client.email || "").toLowerCase().includes(term) ||
          String(client.phone || "").toLowerCase().includes(term) ||
          String(client.address || "").toLowerCase().includes(term) ||
          String(client.website || "").toLowerCase().includes(term);
        const matchesIndustry =
          industryFilter === "all" ||
          String(client.industry || "").toLowerCase() === industryFilter;

        return matchesSearch && matchesIndustry;
      })
      .sort(
        (a, b) => toMillis(getRowTimestamp(b)) - toMillis(getRowTimestamp(a)),
      );
  }, [clients, searchTerm, industryFilter]);

  const groupedClients = useMemo(
    () =>
      groupRowsByOption(filteredClients, groupBy, [
        {
          value: "industry",
          label: "Industry",
          getValue: (client) => client.industry,
          emptyLabel: "Unassigned Industry",
        },
      ]),
    [filteredClients, groupBy],
  );

  const industryOptions = useMemo(
    () => Array.from(new Set(clients.map((client) => client.industry).filter(Boolean))).sort(),
    [clients],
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
                <h1 className="text-3xl font-bold uppercase tracking-tighter text-white">Client Portfolio</h1>
                <p className="text-slate-500 text-[10px] font-bold uppercase tracking-[0.3em] mt-2">Clients Directory</p>
              </div>

              <div className="flex flex-col md:flex-row items-center gap-4">
                <div className="relative group w-full md:w-80">
                  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-orange-500 transition-colors" />
                  <input 
                    type="text"
                    placeholder="Filter by Name, Industry, or Email..."
                    className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl py-3.5 pl-12 pr-4 text-xs focus:border-orange-500 outline-none transition-all backdrop-blur-sm shadow-inner"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <button onClick={() => setIsModalOpen(true)} title="Add Client" aria-label="Add Client" className="bg-orange-600 hover:bg-orange-700 text-white px-6 py-3.5 rounded-2xl font-bold uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-orange-900/20 transition-all active:scale-95">
                  <Plus size={16}/> Register New Client
                </button>
              </div>
            </div>

            <div className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] overflow-hidden backdrop-blur-md shadow-2xl">
              <TableQueryControls
                filters={[
                  {
                    key: "industry",
                    label: "Industry Filter",
                    value: industryFilter,
                    onChange: setIndustryFilter,
                    options: [
                      { value: "all", label: "All Industries" },
                      ...industryOptions.map((industry) => ({
                        value: industry.toLowerCase(),
                        label: industry,
                      })),
                    ],
                  },
                ]}
                groupBy={groupBy}
                onGroupByChange={setGroupBy}
                groupOptions={[
                  { value: TABLE_GROUP_NONE, label: "No Grouping" },
                  { value: "industry", label: "Industry" },
                ]}
              />
              <div className="table-scroll-region max-h-[calc(100vh-22rem)] min-h-[340px] overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-20 bg-slate-950 shadow-sm shadow-black/50">
                    <tr className="border-b border-slate-800 bg-slate-950">
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">Client Branding</th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">Industry Context</th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">Corporate Address</th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">Contact Details</th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider">Date Created</th>
                      <th className="bg-slate-950 px-6 py-4 text-xs font-semibold text-slate-300 uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {loading ? (
                      <tr>
                        <td colSpan="6" className="p-10 text-center text-sm text-slate-500">
                          Loading client portfolio...
                        </td>
                      </tr>
                    ) : filteredClients.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="p-10 text-center text-sm text-slate-500">
                          No clients found for the current search.
                        </td>
                      </tr>
                    ) : (
                    <>
                    {groupedClients.map((group) => (
                      <React.Fragment key={group.key}>
                        {groupBy !== TABLE_GROUP_NONE ? (
                          <tr className="bg-slate-950/80">
                            <td
                              colSpan="6"
                              className="px-6 py-3 text-[10px] font-black uppercase tracking-[0.22em] text-orange-400"
                            >
                              {group.label} ({group.items.length})
                            </td>
                          </tr>
                        ) : null}
                    {group.items.map((client) => (
                      <tr key={client.id} className="group hover:bg-white/5 transition-colors">
                        <td className="p-6">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-center overflow-hidden bg-white/5 shadow-inner">
                              {client.logo ? (
                                <img src={client.logo} className="w-full h-full object-contain p-1.5" alt="Logo" />
                              ) : (
                                <Building2 className="text-slate-700" size={20} />
                              )}
                            </div>
                            <p className="text-sm font-bold text-white uppercase tracking-tight group-hover:text-orange-500 transition-colors">{client.name}</p>
                          </div>
                        </td>
                        <td className="p-6">
                          <span className="text-[9px] font-bold text-orange-500 uppercase tracking-widest bg-orange-500/5 px-2 py-1 rounded border border-orange-500/10">
                            {client.industry}
                          </span>
                        </td>
                        <td className="p-6">
                          <div className="flex items-start gap-2 text-slate-400">
                             <MapPin size={12} className="text-slate-600 mt-1 shrink-0" />
                             <span className="text-xs max-w-[200px] line-clamp-2">{client.address || "No address provided"}</span>
                          </div>
                        </td>
                        <td className="p-6">
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-2 text-slate-400">
                              <Mail size={12} className="text-slate-600" />
                              <span className="text-xs">{client.email || "---"}</span>
                            </div>
                            <div className="flex items-center gap-2 text-slate-400">
                              <Phone size={12} className="text-slate-600" />
                              <span className="text-[10px] font-mono">{client.phone || "---"}</span>
                            </div>
                            {client.website && (
                              <div className="text-[10px] text-slate-500 truncate">{client.website}</div>
                            )}
                          </div>
                        </td>
                        <td className="p-6 text-xs text-slate-400 whitespace-nowrap">
                          {toMillis(getRowTimestamp(client))
                            ? new Date(toMillis(getRowTimestamp(client))).toLocaleString()
                            : "---"}
                        </td>
                        <td className="p-6 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleEditOpen(client)} title="Edit Client" aria-label={`Edit ${client.name}`} className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-blue-500 hover:border-blue-500/50 transition-all shadow-inner">
                              <Edit2 size={14}/>
                            </button>
                            <button onClick={() => handleDelete(client.id, client.name)} title="Delete Client" aria-label={`Delete ${client.name}`} className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 hover:text-red-500 hover:border-red-500/50 transition-all shadow-inner">
                              <Trash2 size={14}/>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                      </React.Fragment>
                    ))}
                    </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-[2.5rem] p-10 shadow-2xl relative max-h-[90vh] overflow-y-auto animate-in zoom-in duration-300">
            <button onClick={closeModal} className="absolute top-8 right-8 text-slate-500 hover:text-white transition-colors">
                <X size={20}/>
            </button>
            <h2 className="text-2xl font-bold text-white uppercase tracking-tighter mb-8">{editingId ? "Update Client" : "Register Client"}</h2>
            <form onSubmit={handleFormSubmit} className="space-y-6">
               <div className="flex flex-col items-center gap-4 p-6 border-2 border-dashed border-slate-800 rounded-3xl bg-slate-950/50 mb-6">
                <label className="cursor-pointer group relative flex flex-col items-center">
                  <div className="w-24 h-24 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center overflow-hidden transition-all group-hover:border-orange-500/50 shadow-inner">
                    {newClient.logo ? <img src={newClient.logo} className="w-full h-full object-contain p-2" alt="Preview" /> : <Camera className={`${isUploading ? 'animate-pulse text-orange-500' : 'text-slate-700'}`} size={32} />}
                  </div>
                  <input type="file" className="hidden" onChange={handleLogoUpload} accept="image/*" />
                  <span className="text-[9px] font-bold text-slate-500 uppercase mt-2 tracking-widest group-hover:text-orange-500 transition-colors">Corporate Logo</span>
                </label>
              </div>

               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Client Name</label>
                  <input required className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all" value={newClient.name} onChange={(e) => setNewClient({...newClient, name: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Industry</label>
                    <select className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none" value={newClient.industry} onChange={(e) => setNewClient({...newClient, industry: e.target.value})}>
                      <option>Oil & Gas</option><option>Renewables</option><option>Manufacturing</option><option>Marine</option><option>Infrastructure</option>
                    </select>
                 </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Physical Address</label>
                <textarea className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all min-h-[80px] resize-none" value={newClient.address} onChange={(e) => setNewClient({...newClient, address: e.target.value})} placeholder="HQ Office Location..." />
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Official Email</label>
                    <input type="email" required className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all" value={newClient.email} onChange={(e) => setNewClient({...newClient, email: e.target.value})} placeholder="contact@client.com" />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Contact Number</label>
                    <input className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all" value={newClient.phone} onChange={(e) => setNewClient({...newClient, phone: e.target.value})} placeholder="+234..." />
                  </div>
               </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">Website</label>
                <input
                  type="url"
                  className="w-full bg-slate-950 border border-slate-800 p-4 rounded-2xl text-sm text-white focus:border-orange-500 outline-none transition-all"
                  value={newClient.website}
                  onChange={(e) => setNewClient({...newClient, website: e.target.value})}
                  placeholder="https://client-site.com"
                />
              </div>
               
              <div className="flex gap-4 pt-4">
                <button type="button" onClick={closeModal} className="flex-1 py-4 text-[10px] font-bold uppercase text-slate-500">Cancel</button>
                <button type="submit" disabled={isUploading || isSaving} className="flex-1 bg-orange-600 py-4 rounded-2xl text-[10px] font-bold uppercase text-white shadow-lg disabled:opacity-50">{isUploading ? "Uploading..." : isSaving ? "Saving..." : editingId ? "Update Data" : "Authorize Client"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientManager;
