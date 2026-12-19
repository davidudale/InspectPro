import React, { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../Auth/firebase";

const DashboardCompanyLogo = () => {
  const [logo, setLogo] = useState("");

  useEffect(() => {
    let active = true;

    getDoc(doc(db, "companyprofile", "default"))
      .then((snapshot) => {
        if (!active || !snapshot.exists()) return;
        const profile = snapshot.data();
        setLogo(profile.logo || profile.companyLogo || profile.companyLogoUrl || "");
      })
      .catch((error) => {
        console.error("Unable to load company logo for dashboard:", error);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!logo) return null;

  return (
    <div className="flex h-14 w-36 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/95 px-3 py-2 shadow-sm sm:h-16 sm:w-44">
      <img
        src={logo}
        alt="Company logo"
        className="max-h-full max-w-full object-contain"
        onError={() => setLogo("")}
      />
    </div>
  );
};

export default DashboardCompanyLogo;
