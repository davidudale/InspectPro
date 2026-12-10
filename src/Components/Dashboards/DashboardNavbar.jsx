import { React, useState } from "react";
import { Menu, X, FileText, LogOut, User } from "lucide-react";
import { auth, db } from "../Auth/firebase";
import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";

const DashboardNavbar = () => {
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      console.log("User signed out successfully");
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Error signing out: ", error);
    }
  };
  return (
    <>
    <nav className="fixed inset-x-0 top-0 z-50 w-full border-b border-slate-800 bg-slate-900/85 backdrop-blur-md">
      <div className="flex h-[73px] items-center justify-between px-4 lg:px-8">
        {/* Logo Section */}
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-orange-700 rounded-sm flex items-center justify-center transform rotate-45">
            <div className="w-3 h-3 bg-white rounded-full -rotate-45"></div>
          </div>
          <span className="text-xl lg:text-2xl font-bold tracking-tighter text-white">
            InspectProEdge<span className="text-orange-500">.</span>
          </span>
        </div>

        {/* Desktop Nav Links */}
        <div className="hidden md:flex items-center space-x-4">
          <span className="text-slate-400 px-4 py-1 text-sm font-bold capitalize tracking-widest">
            Inspector
          </span>
          <button className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-1.5 rounded-sm text-xs font-bold uppercase tracking-widest transition-all hover:scale-105">
            Start Inspection
          </button>
          <button className="bg-red-900/40 hover:bg-red-700 text-white px-4 py-1.5 rounded-sm text-xs font-bold uppercase tracking-widest transition-all" onClick={handleLogout}>
            Logout
          </button>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          className="md:hidden p-2 text-white"
          onClick={() => setIsMenuOpen(!isMenuOpen)}
        >
          {isMenuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {/* Mobile Menu Dropdown */}
      {isMenuOpen && (
        <div className="md:hidden border-t border-slate-800 bg-slate-900 p-4 space-y-4 flex flex-col">
          <button className="w-full text-left px-2 py-2 text-sm text-slate-300">
            Lead Inspector
          </button>
          <button className="w-full bg-orange-600 text-white p-2 rounded-sm text-xs font-bold uppercase">
            Start Inspection
          </button>
          <button
            className="w-full bg-red-900 text-white p-2 rounded-sm text-xs font-bold uppercase"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      )}
    </nav>
    <div className="h-[73px] w-full shrink-0" />
    </>
  );
};

export default DashboardNavbar;
