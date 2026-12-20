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
    <div className="flex h-10 w-20 shrink-0 items-center justify-center rounded-lg  px-1 py-1 shadow-sm sm:h-12 sm:w-20">
      <img
        src={logo}
        alt="Company logo"
        className="max-h-[full] max-w-[full] object-contain"
        onError={() => setLogo("")}
      />
    </div>
  );
};

export default DashboardCompanyLogo;
