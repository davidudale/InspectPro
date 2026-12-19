/* eslint-disable no-unused-vars */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { auth, db } from "../../../Auth/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import {
  Camera,
  ChevronLeft,
  FileDown,
  Printer,
  Save,
  ShieldCheck,
} from "lucide-react";
import AdminNavbar from "../../AdminNavbar";
import AdminSidebar from "../../AdminSidebar";
import ManagerNavbar from "../../ManagerFile/ManagerNavbar";
import ManagerSidebar from "../../ManagerFile/ManagerSidebar";
import SupervisorNavbar from "../../SupervisorFiles/SupervisorNavbar";
import SupervisorSidebar from "../../SupervisorFiles/SupervisorSidebar";
import InternalReviewerNavbar from "../../InternalReviewer/InternalReviewerNavbar";
import InternalReviewerSidebar from "../../InternalReviewer/InternalReviewerSidebar";
import InspectorNavbar from "../../InspectorsFile/InspectorNavbar";
import InspectorSidebar from "../../InspectorsFile/InspectorSidebar";
import { toast } from "react-toastify";
import { getToastErrorMessage } from "../../../../utils/toast";
import {
  enqueueOfflineImageUpload,
  flushOfflineImageUploads,
} from "../../../../utils/offlineUploadQueue";
import { useAuth } from "../../../Auth/AuthContext";
const PEC_PDF_FUNCTION_URL =
  import.meta.env.VITE_PEC_PDF_FUNCTION_URL ||
  "https://us-central1-inspectpro-715dc.cloudfunctions.net/generatePecPdf";

const PIPE_COMPONENT_OPTIONS = [
  "Straight Pipe Runs, Expansion Joints, including where Pipe Rests on Supports",
  "Branch Connections, Including Reinforcement Pads",
  "Elbows, Reducer & Tees",
  "Small Piping Takeoffs (Valves and Piping) Including Gussets",
  "In-line Valves (Block, Check, Control) etc.",
  "Dead Leg(s)",
  "Filter, Strainer, etc",
  "Thermowells & Temperature Indicating Instruments",
  "Orifice Taps",
  "Insulation/Weatherproofing/Jacketing",
  "Temporary Repair Clamps/Enclosures",
];
const ADD_PIPE_COMPONENT_OPTION = "+ Add Pipe Component";
const PIPE_SUPPORT_OPTIONS = [
  "Base Supports / Tee Slides / 'H' Slides",
  "Spring hangers / Support Rods Including Pipe Clamps",
  "Dummy Legs",
  "Anchors/Restraints/Guides",
];
const ADD_PIPE_SUPPORT_OPTION = "+ Add Pipe Support";
const SPECIAL_CONSIDERATION_OPTIONS = [
  "Injection Points",
  "Safety Valve and Associated piping",
];
const ADD_SPECIAL_CONSIDERATION_OPTION = "+ Add Special Consideration";
const PEC_TOC_ROWS = [
  { sn: "1", description: "Cover Sheet", required: "Yes", page: "2" },
  { sn: "2", description: "Executive Summary", required: "Yes", page: "3" },
  { sn: "3", description: "P&ID Drawing", required: "Yes", page: "4" },
  { sn: "4", description: "ISO Drawings", required: "Yes", page: "5" },
  { sn: "5", description: "General Information", required: "Yes", page: "6" },
  { sn: "6", description: "Equipment Calibration Certificate", required: "Yes", page: "7" },
  { sn: "7", description: "Inspector Certificate", required: "Yes", page: "8" },
  { sn: "8", description: "Anomaly Guide Summary", required: "Yes", page: "9" },
  { sn: "9", description: "Summary", required: "Yes", page: "10" },
  { sn: "10", description: "Scan Summary", required: "Yes", page: "11" },
  { sn: "11", description: "Piping Checklist", required: "Yes", page: "12" },
  { sn: "12", description: "Anomaly Report", required: "Yes", page: "13" },
  { sn: "13", description: "Scan Plan", required: "Yes", page: "14" },
  { sn: "14", description: "Scan Data", required: "Yes", page: "15" },
  { sn: "15", description: "Photographic Report", required: "Yes", page: "16 - 22" },
];
const PEC_ANOMALY_GUIDE_DEFAULTS = {
  rows: [
    { damageClass: "Class 0", classification: "" },
  ],
  note: "It should be noted that PEC is primarily a screening technique. The PEC percentage is not, by itself, a substitute for a direct UT thickness measurement, and the actual remaining wall thickness, depth, length, and morphology of the suspected metal loss should be established using an appropriate follow-up examination. The indications provided should be considered reportable and requires confirmatory UT examination before the component can be assessed as acceptable. PEC alone should not be used to determine the final fitness for service or remaining life of the component inspected. ",
};
const PEC_WALL_THICKNESS_SUMMARY_DEFAULTS = [{
  anomalyNumber: "",
  component: "",
  size: "",
  minMeasuredThickness: "",
  acceptableWallThickness: "",
  nominalWallThickness: "",
  remarks: "",
}];
const normalizeWallThicknessSummaryRows = (rows) => {
  if (!Array.isArray(rows) || !rows.length) return PEC_WALL_THICKNESS_SUMMARY_DEFAULTS;
  const populatedRows = rows.filter((row) =>
    Object.values(row || {}).some((value) => String(value || "").trim()),
  );
  return populatedRows.length ? populatedRows : [rows[0]];
};
const PEC_SCAN_MEASUREMENT_DEFAULTS = [{
  zoneNo: "",
  component: "",
  componentSize: "",
  scanMeasurements: "",
  anomalyNo: "",
}];
const PEC_SCAN_DETAIL_DEFAULTS = [{
  zoneNumber: "",
  axialSize: "",
  circumferentialSize: "",
  axialLocation: "",
  circumferentialLocation: "",
  nominalThickness: "",
  corrosionAllowance: "",
  minWallThickness: "",
  maxWallThickness: "",
  averageThickness: "",
  diminution: "",
  percentDiminution: "",
  result: "Reject",
}];
const normalizeScanSummaryRows = (rows, defaults, ignoreDefaultResult = false) => {
  if (!Array.isArray(rows) || !rows.length) return defaults;
  const populatedRows = rows.filter((row) =>
    Object.entries(row || {}).some(([field, value]) =>
      field !== "id" &&
      !(ignoreDefaultResult && field === "result" && value === "Reject") &&
      String(value || "").trim(),
    ),
  );
  return populatedRows.length ? populatedRows : [rows[0]];
};
const PEC_PIPING_CHECKLIST_DEFAULTS = [
  ["GENERAL", "Straight pipe body, Reducer, Tee, connection pipes and reinforcement pads", "OK"],
  ["GENERAL", "Elbow, Flanges and associated Hardware", "ANOMALY"],
  ["GENERAL", "Support, Support legs and dummy legs", "ANOMALY"],
  ["GENERAL", "Temporary repair clamps and wrapping", "OK"],
  ["GENERAL", "Pressure and Temperature gauges", "OK"],
  ["GENERAL", "Safety Valves", "ANOMALY"],
  ["GENERAL", "Coating Condition", "NA"],
  ["GENERAL", "Uncoated surface, if any", "NA"],
  ["GENERAL", "Vibration, If any", "OK"],
  ["GENERAL", "Leak, If any", "OK"],
  ["INSULATION", "Gross openings in insulation jacketing", "ANOMALY"],
  ["INSULATION", "Other mechanical damage", "OK"],
  ["INSULATION", "Loose insulation jacketing", "OK"],
  ["INSULATION", "Missing insulation jacketing", "OK"],
  ["INSULATION", "Deterioration of jacketing material", "OK"],
  ["INSULATION", "Lack of insulation jacketing sealant", "OK"],
  ["INSULATION", "Poor sealing at insulation ends and edges particularly at protrusions e.g., small bore attachments", "OK"],
  ["INSULATION", "Incorrectly installed insulation jacketing", "OK"],
  ["INSULATION", "Loose screws not giving proper sealing", "OK"],
  ["INSULATION", "In-adequate overlaps in insulation jacket", "OK"],
  ["INSULATION", "Bulges in insulation jackets", "OK"],
  ["INSULATION", "Wet insulation", "OK"],
  ["INSULATION", "Structures in place to shield item from direct rain", "OK"],
  ["INSULATION", "Has the insulation thickness been provided as per drawing", "OK"],
  ["INSULATION", "Surface Temperature", "OK"],
].map(([section, description, status], index) => ({
  id: `piping-check-${index + 1}`,
  number: index + 1,
  section,
  description,
  status,
  remarks: "",
}));
const PEC_ANOMALY_REPORT_DEFAULTS = [
  {
    id: "anomaly-report-1",
    anomalyNumber: "1.1",
    damageClass: "",
    component: "",
    comment: "",
    recommendation: "",
    generalViewImage: "",
    closeViewImage: "",
  },
];
const PEC_SCAN_PLAN_DEFAULTS = [
  {
    id: "scan-plan-1",
    name: "",
    geometry: "",
    material: "",
    dimensions: "",
    nominalWallThickness: "",
    coatingInsulation: "",
    jacketMaterial: "",
    jacketThickness: "",
    wiremeshReinforcementBar: "",
    photo: "",
  },
];
const PEC_SCAN_DATA_DEFAULTS = {
  probe: "",
  probeFootprint: "",
  circumferentialFootprint: "",
  pulseDuration: "",
  maxPower: "",
  aScanStartTime: "",
  aScanDuration: "",
  characteristicDecayTime: "",
  jacketDelay: "",
  pecAutosetMainChannel: "",
  acquisitionRate: "",
  lineFilterFrequency: "",
  sizingAlgorithm: "",
  resolution: "",
  result: "",
  limitation: "",
  sizing: "",
  indication: "",
  measurements: [
    {
      id: "scan-data-row-1",
      zone: "",
      scanAreaLength: "",
      scanAreaCircumference: "",
      nominalThickness: "",
      corrosionAllowance: "",
      minThickness: "",
      averageMinThickness: "",
      circumferentialLocation: "",
      axialLocation: "",
      maxThickness: "",
      averageThickness: "",
    },
  ],
};
const buildPecTocRows = (
  anomalyCount = 1,
  scanPlanCount = 1,
  { photoPageStart: explicitPhotoStart, photoPageEnd: explicitPhotoEnd } = {},
) => {
  const anomalyStart = 13;
  const anomalyEnd = anomalyStart + anomalyCount - 1;
  const scanPlanStart = anomalyEnd + 1;
  const scanPlanEnd = scanPlanStart + scanPlanCount - 1;
  const scanDataStart = scanPlanEnd + 1;
  const scanDataEnd = scanDataStart;
  const photoStart = explicitPhotoStart ?? scanDataEnd + 1;
  const photoEnd = explicitPhotoEnd ?? photoStart + 6;
  return PEC_TOC_ROWS.map((row) => {
    if (row.description === "Anomaly Report") {
      return { ...row, page: anomalyStart === anomalyEnd ? `${anomalyStart}` : `${anomalyStart} - ${anomalyEnd}` };
    }
    if (row.description === "Scan Plan") {
      return { ...row, page: scanPlanStart === scanPlanEnd ? `${scanPlanStart}` : `${scanPlanStart} - ${scanPlanEnd}` };
    }
    if (row.description === "Scan Data") return { ...row, page: `${scanDataStart}` };
    if (row.description === "Photographic Report") return { ...row, page: `${photoStart} - ${photoEnd}` };
    return row;
  });
};
const PEC_REFERENCE_DOCUMENT_ROWS = [
  { description: "Scope Of Work", reference: "" },
  { description: "Drawing number (P&ID)", reference: "" },
  { description: "Exxon Mobil Procedure", reference: "" },
  { description: "Phenomenal Energy Procedure", reference: "" },
  { description: "Work Order Number", reference: "" },
];
const PEC_INSPECTION_CRITERIA_ROWS = [
  { standard: "ASNT SNT-TC-1A", description: "Qualification of NDT Personnel" },
  { standard: "ASME V", description: "Non Destructive Testing" },
  { standard: "API 570", description: "Process Piping Inspection Code" },
  { standard: "ASME B31.3", description: "Process Piping Design" },
  { standard: "API 574", description: "Inspection of Piping System Component" },
  { standard: "API 571", description: "Damage Mechanisms affecting Fixed Equipment in the Refining Industry" },
];
const PEC_GENERAL_INFORMATION_DEFAULTS = {
  equipmentDetails: {
    manufacturer: "",
    model: "",
    serialNumber: "",
    probeType: "",
    probeSerialNumber: "",
    cableLength: "",
    calibrationDate: "",
    calibrationDueDate: "",
  },
  systemSettings: {
    channel: "",
    averagingSample: "",
    scanMode: "",
    pulseWidth: "",
    gain: "",
    probeAngle: "",
    dataAcquisitionMode: "",
    digitizationRate: "",
    lowPassFilter: "",
    highPassFilter: "",
    adDelay: "",
    adWidth: "",
  },
  componentDetails: {
    manufacturer: "",
    manufacturedDate: "",
    material: "",
    operatingFluid: "",
    outerDiameter: '',
    operatingPressure: "",
    scheduleNominal: "",
    operationTemperature: "",
  },
  inspectionResult: {
    startDate: "",
    endDate: "",
    sizingAlgorithm: "",
    acceptanceCode: "",
    results: "",
    comments: "",
    recommendations: "",
  },
  note: "It should be noted that PEC is primarily a screening technique. The PEC percentage is not, by itself, a substitute for a direct UT thickness measurement, and the actual remaining wall thickness, depth, length, and morphology of the suspected metal loss should be established using an appropriate follow-up examination. The indications provided should be considered reportable and requires confirmatory UT examination before the component can be assessed as acceptable. PEC alone should not be used to determine the final fitness for service or remaining life of the component inspected.",
};
const PEC_GENERAL_INFORMATION_GROUPS = [
  {
    title: "Equipment Details",
    key: "equipmentDetails",
    fields: [
      ["manufacturer", "Manufacturer"],
      ["model", "Model"],
      ["serialNumber", "Equipment Serial No."],
      ["probeType", "Probe Type"],
      ["probeSerialNumber", "Probe S/N"],
      ["cableLength", "Cable Length"],
      ["calibrationDate", "Equipment Cal Date"],
      ["calibrationDueDate", "Cal Due Date"],
    ],
  },
  {
    title: "System Settings",
    key: "systemSettings",
    fields: [
      ["channel", "Channel"],
      ["averagingSample", "Averaging Sample"],
      ["scanMode", "Scan Mode"],
      ["pulseWidth", "Pulse Width (ns)"],
      ["gain", "Gain"],
      ["probeAngle", "Probe Angle"],
      ["dataAcquisitionMode", "Data Acquisition Mode"],
      ["digitizationRate", "Digitization Rate (MHz)"],
      ["lowPassFilter", "Low Pass Filter (MHz)"],
      ["highPassFilter", "High Pass Filter (MHz)"],
      ["adDelay", "A/D Delay (...)"],
      ["adWidth", "A/D Width (...)"],
    ],
  },
  {
    title: "Component Details",
    key: "componentDetails",
    fields: [
      ["manufacturer", "Manufacturer"],
      ["manufacturedDate", "Manufactured Date"],
      ["material", "Material"],
      ["operatingFluid", "Operating Fluid"],
      ["outerDiameter", "Outer Diameter"],
      ["operatingPressure", "Operating Pressure (Bars)"],
      ["scheduleNominal", "Schedule / Nominal"],
      ["operationTemperature", "Operation Temperature (C)"],
    ],
  },
  {
    title: "Inspection Result",
    key: "inspectionResult",
    fields: [
      ["startDate", "Inspection Start Date"],
      ["endDate", "Inspection End Date"],
      ["sizingAlgorithm", "Sizing Algorithm"],
      ["acceptanceCode", "Acceptance Code"],
      ["results", "Results", true],
      ["comments", "Comments", true],
      ["recommendations", "Recommendations", true],
    ],
  },
];
const UT_OFFLINE_UPLOAD_SCOPE = "ut-report";
const normalizeGeneralPhotos = (photos) =>
  (Array.isArray(photos) ? photos : []).map((photo, index) => ({
    id: String(photo?.id || `general-photo-${Date.now()}-${index}`),
    photo: String(photo?.photo || photo?.url || ""),
    caption: String(photo?.caption || photo?.note || ""),
  }));
const normalizePhotoEntries = (item) => {
  const list = Array.isArray(item?.photos) ? item.photos : [];
  const normalizedList = list
    .map((entry, idx) => ({
      id: String(entry?.id || `${Date.now()}-${idx}`),
      url: String(entry?.url || entry?.photo || "").trim(),
      note: String(entry?.note || "").trim(),
    }))
    .filter((entry) => entry.url);

  if (normalizedList.length) return normalizedList;
  if (item?.photo) {
    return [
      {
        id: `${Date.now()}-legacy`,
        url: String(item.photo || "").trim(),
        note: String(item.photoNote || "").trim(),
      },
    ].filter((entry) => entry.url);
  }
  return [];
};

const fetchLocationLogoFromDirectory = async ({
  locationId = "",
  locationName = "",
  clientId = "",
  clientName = "",
}) => {
  try {
    if (locationId) {
      const locSnap = await getDoc(doc(db, "locations", locationId));
      if (locSnap.exists() && locSnap.data()?.logo) {
        return locSnap.data().logo;
      }
    }
    const normalizedName = String(locationName || "").trim();
    if (!normalizedName) return "";
    const locQuery = query(
      collection(db, "locations"),
      where("name", "==", normalizedName),
      limit(10),
    );
    const snap = await getDocs(locQuery);
    if (snap.empty) return "";
    const docs = snap.docs.map((d) => d.data());
    const matched =
      docs.find(
        (d) =>
          (clientId && d?.clientId === clientId) ||
          (clientName &&
            String(d?.clientName || "").trim().toLowerCase() ===
            String(clientName || "").trim().toLowerCase()),
      ) || docs[0];
    return matched?.logo || "";
  } catch {
    return "";
  }
};

const PecReport = ({
  reportData: reportDataProp,
  companyLogo: companyLogoProp,
  onBack,
  hideControls = false,
  hideSaveReportButton = false,
}) => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSaving, setIsSaving] = useState(false);
  const [projectDocId, setProjectDocId] = useState("");
  const [reportMode, setReportMode] = useState(false);
  const [companyLogo, setCompanyLogo] = useState(companyLogoProp || "");
  const createReportNumber = () => {
    const year = String(new Date().getFullYear()).slice(-2);
    const sequence = String(Math.floor(1 + Math.random() * 999)).padStart(
      3,
      "0",
    );
    return `PEL-WPQ/${year}/${sequence}`;
  };
  const [reportData, setReportData] = useState({
    type: "Ultrasonic Test",
    status: user?.role === "Inspector" ? "New" : "Draft",
    general: {
      client: "",
      platform: "",
      locationId: "",
      locationLogo: "",
      tag: "",
      reportNum: createReportNumber(),
      date: "",
      equipment: "",
      ...PEC_GENERAL_INFORMATION_DEFAULTS,
      customPipeComponents: [],
      customPipeSupports: [],
      customSpecialConsiderations: [],
      diagramImage: "",
      diagramImageNote: "",
      pidImage: "",
      pidImageNote: "",
      isoImage: "",
      isoImageNote: "",
      equipmentCalibrationCertificate: "",
      equipmentCalibrationCertificateNote: "",
      inspectorCertificate: "",
      inspectorCertificateNote: "",
      anomalyGuide: PEC_ANOMALY_GUIDE_DEFAULTS,
      wallThicknessSummary: PEC_WALL_THICKNESS_SUMMARY_DEFAULTS,
      scanSummary: {
        measurementDetails: PEC_SCAN_MEASUREMENT_DEFAULTS,
        scanDetails: PEC_SCAN_DETAIL_DEFAULTS,
      },
      pipingChecklist: PEC_PIPING_CHECKLIST_DEFAULTS,
      anomalyReport: PEC_ANOMALY_REPORT_DEFAULTS,
      scanPlans: PEC_SCAN_PLAN_DEFAULTS,
      scanData: PEC_SCAN_DATA_DEFAULTS,
      scanDataPhoto: "",
      inspectedEquipmentImage: "",
      inspectedEquipmentImageNote: "",
      generalPhotos: [],
      projectId: "",
      inspectionType: "",
    },
    inspection: {
      scope: "",
      method: "",
      findings: "",
      corrosion: "",
      defects: "",
      recommendations: "",
      conclusion: "",
      schematicTitle: "",
      schematicSubtitle: "",
      schematicNotes: "",
      pidTitle: "",
      pipeSupportNotes:
        "Inspected for mechanical damage, sagging, distortion, coating failure, corrosion, pitting, cracks in welds, vibration, corrosion under pipe supports, etc. as applicable.",
      specialConsiderationNotes:
        "Inspected for signs of leakage, mechanical damage, coating failure, corrosion, pitting, cracks in welds, vibration, etc. as applicable.",
    },
    observations: [
      {
        id: Date.now(),
        title: "",
        refSn: "",
        equipmentId: "",
        equipmentDescription: "",
        pageNo: "",
        description: "",
        photo: "",
        photoNote: "",
      },
    ],
    checklist: [
      {
        id: `${Date.now()}-checklist`,
        equipmentId: "",
        equipmentDescription: "",
        anomaly: "No",
        pageNo: "",
        photo: "",
        photoNote: "",
        photos: [],
      },
    ],
    pipeSupports: [
      {
        id: `${Date.now()}-support`,
        equipmentDescription: "",
        anomaly: "N/A.",
        pageNo: "",
        photo: "",
        photoNote: "",
        photos: [],
      },
    ],
    specialConsiderations: [
      {
        id: `${Date.now()}-special`,
        equipmentDescription: "",
        anomaly: "N/A.",
        pageNo: "NA",
        photo: "",
        photoNote: "",
        photos: [],
      },
    ],
    utm: [
      {
        id: "A1",
        tieIn: "A1",
        points: Array.from({ length: 6 }, (_, idx) => ({
          id: `${Date.now()}-A1-${idx}`,
          point: idx + 1,
          nominal: "",
          add: "",
          min: "",
          observation: "",
        })),
      },
    ],
    signoff: {
      inspector: "",
      supervisor: "",
      manager: "",
      inspectorQualification: "",
      reviewerQualification: "",
      managerQualification: "",
      inspectorSignature: "",
      reviewerSignature: "",
      managerSignature: "",
    },
    customSections: [],
    referenceDocuments: PEC_REFERENCE_DOCUMENT_ROWS,
    inspectionCriteria: PEC_INSPECTION_CRITERIA_ROWS,
  });
  useEffect(() => {
    if (!reportDataProp) return;
    setReportData((prev) => ({
      ...prev,
      ...reportDataProp,
      referenceDocuments: Array.isArray(reportDataProp.referenceDocuments)
        ? reportDataProp.referenceDocuments
        : prev.referenceDocuments || PEC_REFERENCE_DOCUMENT_ROWS,
      inspectionCriteria: Array.isArray(reportDataProp.inspectionCriteria)
        ? reportDataProp.inspectionCriteria
        : prev.inspectionCriteria || PEC_INSPECTION_CRITERIA_ROWS,
      general: {
        ...prev.general,
        ...(reportDataProp.general || {}),
        generalPhotos: normalizeGeneralPhotos(
          reportDataProp.general?.generalPhotos ?? prev.general?.generalPhotos,
        ),
        anomalyGuide: {
          ...PEC_ANOMALY_GUIDE_DEFAULTS,
          ...(reportDataProp.general?.anomalyGuide || {}),
          rows: Array.isArray(reportDataProp.general?.anomalyGuide?.rows)
            ? reportDataProp.general.anomalyGuide.rows
            : PEC_ANOMALY_GUIDE_DEFAULTS.rows,
        },
        wallThicknessSummary: normalizeWallThicknessSummaryRows(
          reportDataProp.general?.wallThicknessSummary || prev.general?.wallThicknessSummary,
        ),
        scanSummary: {
          measurementDetails: normalizeScanSummaryRows(
            reportDataProp.general?.scanSummary?.measurementDetails || prev.general?.scanSummary?.measurementDetails,
            PEC_SCAN_MEASUREMENT_DEFAULTS,
          ),
          scanDetails: normalizeScanSummaryRows(
            reportDataProp.general?.scanSummary?.scanDetails || prev.general?.scanSummary?.scanDetails,
            PEC_SCAN_DETAIL_DEFAULTS,
            true,
          ),
        },
        pipingChecklist: Array.isArray(reportDataProp.general?.pipingChecklist)
          ? reportDataProp.general.pipingChecklist
          : prev.general?.pipingChecklist || PEC_PIPING_CHECKLIST_DEFAULTS,
        anomalyReport: Array.isArray(reportDataProp.general?.anomalyReport)
          ? reportDataProp.general.anomalyReport
          : prev.general?.anomalyReport || PEC_ANOMALY_REPORT_DEFAULTS,
        scanPlans: Array.isArray(reportDataProp.general?.scanPlans)
          ? reportDataProp.general.scanPlans
          : prev.general?.scanPlans || PEC_SCAN_PLAN_DEFAULTS,
        scanData: {
          ...PEC_SCAN_DATA_DEFAULTS,
          ...(prev.general?.scanData || {}),
          ...(reportDataProp.general?.scanData || {}),
          measurements: Array.isArray(reportDataProp.general?.scanData?.measurements)
            ? reportDataProp.general.scanData.measurements
            : prev.general?.scanData?.measurements || PEC_SCAN_DATA_DEFAULTS.measurements,
        },
        equipmentDetails: {
          ...PEC_GENERAL_INFORMATION_DEFAULTS.equipmentDetails,
          ...(prev.general?.equipmentDetails || {}),
          ...(reportDataProp.general?.equipmentDetails || {}),
        },
        systemSettings: {
          ...PEC_GENERAL_INFORMATION_DEFAULTS.systemSettings,
          ...(prev.general?.systemSettings || {}),
          ...(reportDataProp.general?.systemSettings || {}),
        },
        componentDetails: {
          ...PEC_GENERAL_INFORMATION_DEFAULTS.componentDetails,
          ...(prev.general?.componentDetails || {}),
          ...(reportDataProp.general?.componentDetails || {}),
        },
        inspectionResult: {
          ...PEC_GENERAL_INFORMATION_DEFAULTS.inspectionResult,
          ...(prev.general?.inspectionResult || {}),
          ...(reportDataProp.general?.inspectionResult || {}),
        },
        note:
          reportDataProp.general?.note ||
          prev.general?.note ||
          PEC_GENERAL_INFORMATION_DEFAULTS.note,
      },
      inspection: { ...prev.inspection, ...(reportDataProp.inspection || {}) },
      observations:
        reportDataProp.observations && reportDataProp.observations.length
          ? reportDataProp.observations
          : prev.observations,
      checklist:
        reportDataProp.checklist && reportDataProp.checklist.length
          ? reportDataProp.checklist
          : prev.checklist,
      pipeSupports:
        reportDataProp.pipeSupports && reportDataProp.pipeSupports.length
          ? reportDataProp.pipeSupports
          : prev.pipeSupports,
      specialConsiderations:
        reportDataProp.specialConsiderations &&
          reportDataProp.specialConsiderations.length
          ? reportDataProp.specialConsiderations
          : prev.specialConsiderations,
      signoff: { ...prev.signoff, ...(reportDataProp.signoff || {}) },
      customSections:
        reportDataProp.customSections || prev.customSections || [],
      utm: reportDataProp.utm || prev.utm || [],
    }));
  }, [reportDataProp]);
  const isSupervisorRole =
    user?.role === "External_Reviewer" ||
    user?.role === "Lead Inspector" ||
    user?.role === "Internal_Reviewer";
  const canSaveReport =
    user?.role === "Inspector" ||
    user?.role === "Lead Inspector" ||
    user?.role === "External_Reviewer" ||
    user?.role === "Internal_Reviewer" ||
    user?.role === "Manager";
  const canSendForConfirmation = canSaveReport;
  const canViewInspectorSignature = [
    "Inspector",
    "Lead Inspector",
    "External_Reviewer",
    "Internal_Reviewer",
    "Manager",
    "Admin",
  ].includes(user?.role);
  const canEditInspectorSignature =
    user?.role === "Inspector" || user?.role === "Admin";
  const canViewLeadSignature = [
    "Lead Inspector",
    "External_Reviewer",
    "Internal_Reviewer",
    "Manager",
    "Admin",
  ].includes(user?.role);
  const canEditLeadSignature =
    user?.role === "Lead Inspector" ||
    user?.role === "External_Reviewer" ||
    user?.role === "Internal_Reviewer" ||
    user?.role === "Admin";
  const canViewManagerSignature =
    user?.role === "Manager" || user?.role === "Admin";
  const canEditManagerSignature =
    user?.role === "Manager" || user?.role === "Admin";
  // Role-aware visibility for signoff name fields.
  const canViewInspectorField = canViewInspectorSignature;
  const canViewLeadField = canViewLeadSignature;
  const canViewManagerField = canViewManagerSignature;
  const Navbar =
    user?.role === "Admin"
      ? AdminNavbar
      : user?.role === "Manager"
        ? ManagerNavbar
        : user?.role === "Internal_Reviewer"
          ? InternalReviewerNavbar
          : isSupervisorRole
            ? SupervisorNavbar
            : InspectorNavbar;
  const Sidebar =
    user?.role === "Admin"
      ? AdminSidebar
      : user?.role === "Manager"
        ? ManagerSidebar
        : user?.role === "Internal_Reviewer"
          ? InternalReviewerSidebar
          : isSupervisorRole
            ? SupervisorSidebar
            : InspectorSidebar;

  useEffect(() => {
    const initializeFromPrefill = async () => {
      if (!location.state?.preFill) return;

      const p = location.state.preFill;
      const projectKey = p.id || p.projectDocId || p.projectId || "";
      const reportKey = p.reportId || p.reportDocId || p.reportKey || "";
      const prefillInspectorName =
        p.inspectorName || p.assignedInspectorName || "";
      const prefillSupervisorName =
        p.supervisorName || p.assignedSupervisorName || "";
      const prefillManagerName =
        p.managerName || p.assignedManagerName || "";

      setReportData((prev) => ({
        ...prev,
        general: {
          ...prev.general,
          tag: p.equipmentTag || p.tag || "",
          equipment: p.equipmentCategory || p.assetType || p.equipment || "",
          platform: p.locationName || p.location || "",
          locationId: p.locationId || prev.general.locationId || "",
          locationLogo:
            p.locationLogo || p.location?.logo || prev.general.locationLogo || "",
          client: p.clientName || p.client || "",
          clientId: p.clientId || prev.general.clientId || "",
          contract: p.contractNumber || p.contract || prev.general.contract || "",
          projectName: p.projectName || p.project || "",
          inspectionTypeName: p.inspectionTypeName || "",
          inspectionTypeCode: p.inspectionTypeCode || "",
          clientLogo: p.clientLogo || p.logo || prev.general.clientLogo || "",
          reportNum: p.reportNum || p.reportNo || prev.general.reportNum,
          date: new Date().toISOString().split("T")[0],
          projectId: projectKey,
          supervisorName: p.supervisorName || p.assignedSupervisorName || "",
          assignedSupervisorName:
            p.assignedSupervisorName || p.supervisorName || "",
        },
        signoff: {
          ...prev.signoff,
          inspector: prev.signoff.inspector || prefillInspectorName,
          reviewer: prev.signoff.reviewer || prefillSupervisorName,
          manager: prev.signoff.manager || prefillManagerName,
        },
      }));

      if (!projectKey) return;

      let resolvedProjectDoc = null;

      if (projectKey) {
        const directSnap = await getDoc(doc(db, "projects", projectKey));
        if (directSnap.exists()) {
          resolvedProjectDoc = directSnap;
        } else {
          const projectQuery = query(
            collection(db, "projects"),
            where("projectId", "==", projectKey),
            limit(1),
          );
          const snapshot = await getDocs(projectQuery);
          if (!snapshot.empty) {
            resolvedProjectDoc = snapshot.docs[0];
          }
        }
      }

      if (!resolvedProjectDoc && reportKey) {
        const byLegacyReportId = query(
          collection(db, "projects"),
          where("report.migratedFrom", "==", reportKey),
          limit(1),
        );
        const legacySnap = await getDocs(byLegacyReportId);
        if (!legacySnap.empty) {
          resolvedProjectDoc = legacySnap.docs[0];
        }
      }

      if (!resolvedProjectDoc && reportKey) {
        const byEmbeddedReportId = query(
          collection(db, "projects"),
          where("report.reportId", "==", reportKey),
          limit(1),
        );
        const embeddedSnap = await getDocs(byEmbeddedReportId);
        if (!embeddedSnap.empty) {
          resolvedProjectDoc = embeddedSnap.docs[0];
        }
      }

      if (resolvedProjectDoc) {
        setProjectDocId(resolvedProjectDoc.id);
        const projectData = resolvedProjectDoc.data();
        if (projectData?.report) {
          const existingData = projectData.report;
          setReportData({
            ...existingData,
            referenceDocuments: Array.isArray(existingData.referenceDocuments)
              ? existingData.referenceDocuments
              : PEC_REFERENCE_DOCUMENT_ROWS,
            inspectionCriteria: Array.isArray(existingData.inspectionCriteria)
              ? existingData.inspectionCriteria
              : PEC_INSPECTION_CRITERIA_ROWS,
            status:
              projectData?.status ||
              existingData.status ||
              (user?.role === "Inspector" ? "New" : "Draft"),
            general: {
              ...existingData.general,
              generalPhotos: normalizeGeneralPhotos(existingData.general?.generalPhotos),
              equipmentDetails: {
                ...PEC_GENERAL_INFORMATION_DEFAULTS.equipmentDetails,
                ...(existingData.general?.equipmentDetails || {}),
              },
              systemSettings: {
                ...PEC_GENERAL_INFORMATION_DEFAULTS.systemSettings,
                ...(existingData.general?.systemSettings || {}),
              },
              componentDetails: {
                ...PEC_GENERAL_INFORMATION_DEFAULTS.componentDetails,
                ...(existingData.general?.componentDetails || {}),
              },
              inspectionResult: {
                ...PEC_GENERAL_INFORMATION_DEFAULTS.inspectionResult,
                ...(existingData.general?.inspectionResult || {}),
              },
              note:
                existingData.general?.note || PEC_GENERAL_INFORMATION_DEFAULTS.note,
              clientLogo:
                existingData?.general?.clientLogo ||
                projectData?.clientLogo ||
                projectData?.client?.logo ||
                "",
              locationId:
                existingData?.general?.locationId ||
                projectData?.locationId ||
                "",
              locationLogo:
                existingData?.general?.locationLogo ||
                projectData?.locationLogo ||
                projectData?.location?.logo ||
                "",
              projectName:
                existingData?.general?.projectName ||
                projectData?.projectName ||
                "",
              inspectionTypeName:
                existingData?.general?.inspectionTypeName ||
                projectData?.inspectionTypeName ||
                "",
              inspectionTypeCode:
                existingData?.general?.inspectionTypeCode ||
                projectData?.inspectionTypeCode ||
                "",
            },
            signoff: {
              ...(existingData.signoff || {}),
              inspector:
                existingData?.signoff?.inspector ||
                projectData?.inspectorName ||
                prefillInspectorName ||
                "",
              reviewer:
                existingData?.signoff?.reviewer ||
                projectData?.supervisorName ||
                prefillSupervisorName ||
                "",
              manager:
                existingData?.signoff?.manager ||
                projectData?.managerName ||
                prefillManagerName ||
                "",
            },
          });
          toast.info("Previous ultrasonic Thickness report loaded for correction.");
        } else if (projectData?.status) {
          setReportData((prev) => ({
            ...prev,
            status: projectData.status,
            general: {
              ...prev.general,
              clientLogo:
                prev.general.clientLogo ||
                projectData?.clientLogo ||
                projectData?.client?.logo ||
                "",
              locationId:
                prev.general.locationId || projectData?.locationId || "",
              locationLogo:
                prev.general.locationLogo ||
                projectData?.locationLogo ||
                projectData?.location?.logo ||
                "",
              projectName:
                prev.general.projectName || projectData?.projectName || "",
              inspectionTypeName:
                prev.general.inspectionTypeName ||
                projectData?.inspectionTypeName ||
                "",
              inspectionTypeCode:
                prev.general.inspectionTypeCode ||
                projectData?.inspectionTypeCode ||
                "",
            },
            signoff: {
              ...prev.signoff,
              inspector:
                prev.signoff.inspector ||
                projectData?.inspectorName ||
                prefillInspectorName ||
                "",
              reviewer:
                prev.signoff.reviewer ||
                projectData?.supervisorName ||
                prefillSupervisorName ||
                "",
              manager:
                prev.signoff.manager ||
                projectData?.managerName ||
                prefillManagerName ||
                "",
            },
          }));
        }
      } else if (projectKey) {
        setProjectDocId(projectKey);
      }

      const resolvedProjectData = resolvedProjectDoc?.data?.() || {};
      const existingLocationLogo =
        resolvedProjectData?.report?.general?.locationLogo ||
        resolvedProjectData?.locationLogo ||
        resolvedProjectData?.location?.logo ||
        p.locationLogo ||
        p.location?.logo ||
        "";
      if (!existingLocationLogo) {
        const fetchedLogo = await fetchLocationLogoFromDirectory({
          locationId:
            resolvedProjectData?.report?.general?.locationId ||
            resolvedProjectData?.locationId ||
            p.locationId ||
            "",
          locationName:
            resolvedProjectData?.report?.general?.platform ||
            resolvedProjectData?.locationName ||
            p.locationName ||
            p.location ||
            "",
          clientId: resolvedProjectData?.clientId || p.clientId || "",
          clientName:
            resolvedProjectData?.report?.general?.client ||
            resolvedProjectData?.clientName ||
            p.clientName ||
            p.client ||
            "",
        });
        if (fetchedLogo) {
          setReportData((prev) => ({
            ...prev,
            general: {
              ...prev.general,
              locationLogo: prev.general.locationLogo || fetchedLogo,
            },
          }));
        }
      }
    };

    initializeFromPrefill();
  }, [location.state, user?.role]);

  useEffect(() => {
    if (companyLogoProp) {
      setCompanyLogo(companyLogoProp);
      return;
    }
    const loadCompanyProfile = async () => {
      try {
        const snap = await getDoc(doc(db, "companyprofile", "default"));
        if (snap.exists()) {
          const data = snap.data() || {};
          setCompanyLogo(
            data.logo ||
            data.companyLogo ||
            data.companyLogoUrl ||
            data.image ||
            "",
          );
        }
      } catch (error) {
        console.error("Failed to load company profile:", error);
      }
    };

    loadCompanyProfile();
  }, [companyLogoProp]);

  const handleChange = (section, field, value) => {
    setReportData((prev) => ({
      ...prev,
      [section]: { ...prev[section], [field]: value },
    }));
  };

  const handleGeneralGroupChange = (group, field, value) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        [group]: {
          ...PEC_GENERAL_INFORMATION_DEFAULTS[group],
          ...(prev.general?.[group] || {}),
          [field]: value,
        },
      },
    }));
  };

  const updateAnomalyGuide = (field, value, rowIndex = null) => {
    setReportData((prev) => {
      const currentGuide = prev.general?.anomalyGuide || PEC_ANOMALY_GUIDE_DEFAULTS;
      const rows = Array.isArray(currentGuide.rows)
        ? currentGuide.rows
        : PEC_ANOMALY_GUIDE_DEFAULTS.rows;
      return {
        ...prev,
        general: {
          ...prev.general,
          anomalyGuide: {
            ...PEC_ANOMALY_GUIDE_DEFAULTS,
            ...currentGuide,
            rows:
              rowIndex === null
                ? rows
                : rows.map((row, index) =>
                  index === rowIndex ? { ...row, [field]: value } : row,
                ),
            ...(rowIndex === null ? { [field]: value } : {}),
          },
        },
      };
    });
  };

  const addAnomalyGuideRow = () => {
    setReportData((prev) => {
      const guide = prev.general?.anomalyGuide || PEC_ANOMALY_GUIDE_DEFAULTS;
      const rows = Array.isArray(guide.rows) && guide.rows.length
        ? guide.rows
        : PEC_ANOMALY_GUIDE_DEFAULTS.rows;
      return {
        ...prev,
        general: {
          ...prev.general,
          anomalyGuide: {
            ...PEC_ANOMALY_GUIDE_DEFAULTS,
            ...guide,
            rows: [
              ...rows,
              {
                damageClass: `Class ${rows.length}`,
                classification: "",
                generalDescription: "",
                action: "",
                color: "",
              },
            ],
          },
        },
      };
    });
  };

  const removeAnomalyGuideRow = (rowIndex) => {
    setReportData((prev) => {
      const guide = prev.general?.anomalyGuide || PEC_ANOMALY_GUIDE_DEFAULTS;
      const rows = Array.isArray(guide.rows) ? guide.rows : PEC_ANOMALY_GUIDE_DEFAULTS.rows;
      if (rows.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          anomalyGuide: { ...guide, rows: rows.filter((_, index) => index !== rowIndex) },
        },
      };
    });
  };

  const updateWallThicknessSummary = (rowIndex, field, value) => {
    setReportData((prev) => {
      const rows = Array.isArray(prev.general?.wallThicknessSummary)
        ? prev.general.wallThicknessSummary
        : PEC_WALL_THICKNESS_SUMMARY_DEFAULTS;
      return {
        ...prev,
        general: {
          ...prev.general,
          wallThicknessSummary: rows.map((row, index) =>
            index === rowIndex ? { ...row, [field]: value } : row,
          ),
        },
      };
    });
  };

  const addWallThicknessSummaryRow = () => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        wallThicknessSummary: [
          ...(prev.general?.wallThicknessSummary || PEC_WALL_THICKNESS_SUMMARY_DEFAULTS),
          { ...PEC_WALL_THICKNESS_SUMMARY_DEFAULTS[0] },
        ],
      },
    }));
  };

  const removeWallThicknessSummaryRow = (rowIndex) => {
    setReportData((prev) => {
      const rows = prev.general?.wallThicknessSummary || PEC_WALL_THICKNESS_SUMMARY_DEFAULTS;
      if (rows.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          wallThicknessSummary: rows.filter((_, index) => index !== rowIndex),
        },
      };
    });
  };

  const updateScanSummaryRow = (tableKey, rowIndex, field, value) => {
    setReportData((prev) => {
      const defaults =
        tableKey === "measurementDetails"
          ? PEC_SCAN_MEASUREMENT_DEFAULTS
          : PEC_SCAN_DETAIL_DEFAULTS;
      const scanSummary = prev.general?.scanSummary || {};
      const rows = Array.isArray(scanSummary[tableKey])
        ? scanSummary[tableKey]
        : defaults;
      return {
        ...prev,
        general: {
          ...prev.general,
          scanSummary: {
            ...scanSummary,
            [tableKey]: rows.map((row, index) =>
              index === rowIndex ? { ...row, [field]: value } : row,
            ),
          },
        },
      };
    });
  };

  const addScanSummaryRow = (tableKey) => {
    const defaults = tableKey === "measurementDetails"
      ? PEC_SCAN_MEASUREMENT_DEFAULTS
      : PEC_SCAN_DETAIL_DEFAULTS;
    setReportData((prev) => {
      const scanSummary = prev.general?.scanSummary || {};
      const rows = scanSummary[tableKey] || defaults;
      return {
        ...prev,
        general: {
          ...prev.general,
          scanSummary: {
            ...scanSummary,
            [tableKey]: [...rows, { ...defaults[0] }],
          },
        },
      };
    });
  };

  const removeScanSummaryRow = (tableKey, rowIndex) => {
    setReportData((prev) => {
      const defaults = tableKey === "measurementDetails"
        ? PEC_SCAN_MEASUREMENT_DEFAULTS
        : PEC_SCAN_DETAIL_DEFAULTS;
      const scanSummary = prev.general?.scanSummary || {};
      const rows = scanSummary[tableKey] || defaults;
      if (rows.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          scanSummary: {
            ...scanSummary,
            [tableKey]: rows.filter((_, index) => index !== rowIndex),
          },
        },
      };
    });
  };

  const updatePipingChecklistRow = (rowIndex, field, value) => {
    setReportData((prev) => {
      const rows = Array.isArray(prev.general?.pipingChecklist)
        ? prev.general.pipingChecklist
        : PEC_PIPING_CHECKLIST_DEFAULTS;
      return {
        ...prev,
        general: {
          ...prev.general,
          pipingChecklist: rows.map((row, index) =>
            index === rowIndex ? { ...row, [field]: value } : row,
          ),
        },
      };
    });
  };

  const updateAnomalyReportRow = (rowIndex, field, value) => {
    setReportData((prev) => {
      const rows = Array.isArray(prev.general?.anomalyReport)
        ? prev.general.anomalyReport
        : PEC_ANOMALY_REPORT_DEFAULTS;
      return {
        ...prev,
        general: {
          ...prev.general,
          anomalyReport: rows.map((row, index) =>
            index === rowIndex ? { ...row, [field]: value } : row,
          ),
        },
      };
    });
  };

  const addAnomalyReportRow = () => {
    setReportData((prev) => {
      const rows = Array.isArray(prev.general?.anomalyReport)
        ? prev.general.anomalyReport
        : PEC_ANOMALY_REPORT_DEFAULTS;
      return {
        ...prev,
        general: {
          ...prev.general,
          anomalyReport: [
            ...rows,
            {
              id: `anomaly-report-${Date.now()}`,
              anomalyNumber: `1.${rows.length + 1}`,
              damageClass: "",
              component: "",
              comment: "",
              recommendation: "",
              generalViewImage: "",
              closeViewImage: "",
            },
          ],
        },
      };
    });
  };

  const removeAnomalyReportRow = (rowId) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        anomalyReport: (prev.general?.anomalyReport || PEC_ANOMALY_REPORT_DEFAULTS)
          .filter((row) => row.id !== rowId),
      },
    }));
  };

  const updateScanPlan = (rowId, field, value) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        scanPlans: (prev.general?.scanPlans || PEC_SCAN_PLAN_DEFAULTS).map((plan) =>
          plan.id === rowId ? { ...plan, [field]: value } : plan,
        ),
      },
    }));
  };

  const updateGeneralPhoto = (photoId, field, value) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        generalPhotos: normalizeGeneralPhotos(prev.general?.generalPhotos).map((photo) =>
          photo.id === photoId ? { ...photo, [field]: value } : photo,
        ),
      },
    }));
  };

  const addGeneralPhoto = () => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        generalPhotos: [
          ...normalizeGeneralPhotos(prev.general?.generalPhotos),
          { id: `general-photo-${Date.now()}`, photo: "", caption: "" },
        ],
      },
    }));
  };

  const removeGeneralPhoto = (photoId) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        generalPhotos: normalizeGeneralPhotos(prev.general?.generalPhotos).filter(
          (photo) => photo.id !== photoId,
        ),
      },
    }));
  };

  const addScanPlan = () => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        scanPlans: [
          ...(prev.general?.scanPlans || PEC_SCAN_PLAN_DEFAULTS),
          {
            id: `scan-plan-${Date.now()}`,
            name: "",
            geometry: "",
            material: "",
            dimensions: "",
            nominalWallThickness: "",
            coatingInsulation: "",
            jacketMaterial: "",
            jacketThickness: "",
            wiremeshReinforcementBar: "",
            photo: "",
          },
        ],
      },
    }));
  };

  const removeScanPlan = (rowId) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        scanPlans: (prev.general?.scanPlans || PEC_SCAN_PLAN_DEFAULTS).filter((plan) => plan.id !== rowId),
      },
    }));
  };

  const updateScanDataField = (field, value) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        scanData: { ...PEC_SCAN_DATA_DEFAULTS, ...(prev.general?.scanData || {}), [field]: value },
      },
    }));
  };

  const updateScanDataMeasurement = (rowIndex, field, value) => {
    setReportData((prev) => {
      const rows = prev.general?.scanData?.measurements || PEC_SCAN_DATA_DEFAULTS.measurements;
      return {
        ...prev,
        general: {
          ...prev.general,
          scanData: {
            ...PEC_SCAN_DATA_DEFAULTS,
            ...(prev.general?.scanData || {}),
            measurements: rows.map((row, index) => index === rowIndex ? { ...row, [field]: value } : row),
          },
        },
      };
    });
  };

  const addScanDataMeasurement = () => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        scanData: {
          ...PEC_SCAN_DATA_DEFAULTS,
          ...(prev.general?.scanData || {}),
          measurements: [
            ...(prev.general?.scanData?.measurements || PEC_SCAN_DATA_DEFAULTS.measurements),
            { ...PEC_SCAN_DATA_DEFAULTS.measurements[0], id: `scan-data-row-${Date.now()}` },
          ],
        },
      },
    }));
  };

  const removeScanDataMeasurement = (rowId) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        scanData: {
          ...PEC_SCAN_DATA_DEFAULTS,
          ...(prev.general?.scanData || {}),
          measurements: (prev.general?.scanData?.measurements || PEC_SCAN_DATA_DEFAULTS.measurements).filter((row) => row.id !== rowId),
        },
      },
    }));
  };

  const updateReferenceTableRow = (tableKey, index, field, value) => {
    setReportData((prev) => {
      const defaults =
        tableKey === "referenceDocuments"
          ? PEC_REFERENCE_DOCUMENT_ROWS
          : PEC_INSPECTION_CRITERIA_ROWS;
      const rows = Array.isArray(prev[tableKey]) ? prev[tableKey] : defaults;
      return {
        ...prev,
        [tableKey]: rows.map((row, rowIndex) =>
          rowIndex === index ? { ...row, [field]: value } : row,
        ),
      };
    });
  };

  const uploadImageToCloudinary = async (
    file,
    label = "image",
    { silent = false } = {},
  ) => {
    const cloudName = "dsgzpl0xt";
    const uploadPreset = "inspectpro";
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", uploadPreset);

    if (!silent) {
      toast.info(`Uploading ${label}...`);
    }
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: "POST",
        body: formData,
      },
    );
    const data = await res.json();
    if (!res.ok || !data?.secure_url) {
      throw new Error(data?.error?.message || "Cloudinary upload failed.");
    }
    return data.secure_url;
  };

  const queueOfflineUpload = async ({ file, label, target }) => {
    const queued = await enqueueOfflineImageUpload({
      scope: UT_OFFLINE_UPLOAD_SCOPE,
      file,
      label,
      target,
      meta: {
        projectId: reportData?.general?.projectId || "",
        reportNum: reportData?.general?.reportNum || "",
      },
    });
    toast.info(
      `${label} queued for upload. It will sync automatically when you are back online.`,
    );
    return queued;
  };

  const applyUploadedUrlFromQueue = useCallback(
    (queuedItem, uploadedUrl) => {
      const target = queuedItem?.target || {};
      if (!target?.kind) return;

      if (target.kind === "general-image") {
        handleChange("general", target.field, uploadedUrl);
        return;
      }
      if (target.kind === "observation-photo") {
        updateObservation(target.obsId, "photo", uploadedUrl);
        return;
      }
      if (target.kind === "anomaly-report-image") {
        setReportData((prev) => ({
          ...prev,
          general: {
            ...prev.general,
            anomalyReport: (prev.general?.anomalyReport || PEC_ANOMALY_REPORT_DEFAULTS).map((row) =>
              row.id === target.rowId ? { ...row, [target.field]: uploadedUrl } : row,
            ),
          },
        }));
        return;
      }
      if (target.kind === "scan-plan-image") {
        setReportData((prev) => ({
          ...prev,
          general: {
            ...prev.general,
            scanPlans: (prev.general?.scanPlans || PEC_SCAN_PLAN_DEFAULTS).map((plan) =>
              plan.id === target.rowId ? { ...plan, photo: uploadedUrl } : plan,
            ),
          },
        }));
        return;
      }
      if (target.kind === "general-photo") {
        setReportData((prev) => ({
          ...prev,
          general: {
            ...prev.general,
            generalPhotos: normalizeGeneralPhotos(prev.general?.generalPhotos).map((photo) =>
              photo.id === target.photoId ? { ...photo, photo: uploadedUrl } : photo,
            ),
          },
        }));
        return;
      }
      if (target.kind === "checklist-photo") {
        appendPhotosToChecklistItem(target.itemId, [uploadedUrl]);
        return;
      }
      if (target.kind === "pipe-support-photo") {
        appendPhotosToPipeSupportItem(target.itemId, [uploadedUrl]);
        return;
      }
      if (target.kind === "special-consideration-photo") {
        appendPhotosToSpecialConsiderationItem(target.itemId, [uploadedUrl]);
        return;
      }
      if (target.kind === "signoff-image") {
        handleChange("signoff", target.field, uploadedUrl);
      }
    },
    [],
  );

  const flushQueuedUploads = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    try {
      const result = await flushOfflineImageUploads({
        scope: UT_OFFLINE_UPLOAD_SCOPE,
        uploadFn: (file, queuedItem) =>
          uploadImageToCloudinary(file, queuedItem?.label || "image", {
            silent: true,
          }),
        onUploaded: (queuedItem, uploadedUrl) => {
          applyUploadedUrlFromQueue(queuedItem, uploadedUrl);
        },
      });

      if (result.uploaded > 0) {
        toast.success(
          `${result.uploaded} queued upload${result.uploaded > 1 ? "s" : ""} synced.`,
        );
      }
      if (result.failed > 0) {
        toast.warn(
          `${result.failed} queued upload${result.failed > 1 ? "s" : ""} could not sync.`,
        );
      }
    } catch (error) {
      console.error("Failed to flush offline UT uploads:", error);
    }
  }, [applyUploadedUrlFromQueue]);

  useEffect(() => {
    const handleOnlineSync = () => {
      flushQueuedUploads();
    };
    window.addEventListener("online", handleOnlineSync);
    window.addEventListener("inspectpro-sync-offline-uploads", handleOnlineSync);
    flushQueuedUploads();
    return () => {
      window.removeEventListener("online", handleOnlineSync);
      window.removeEventListener(
        "inspectpro-sync-offline-uploads",
        handleOnlineSync,
      );
    };
  }, [flushQueuedUploads]);

  const handleGeneralImageUpload = async (field, file, label) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label,
          target: { kind: "general-image", field },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, label);
      handleChange("general", field, url);
      toast.success(`${label} uploaded.`);
    } catch (error) {
      toast.error(getToastErrorMessage(error, `Unable to upload ${label.toLowerCase()}.`));
    }
  };

  const handleObservationPhotoUpload = async (obsId, file) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label: "observation photo",
          target: { kind: "observation-photo", obsId },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, "observation photo");
      updateObservation(obsId, "photo", url);
      toast.success("Observation photo uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the observation photo."));
    }
  };

  const handleAnomalyReportImageUpload = async (rowId, field, file) => {
    const label = field === "generalViewImage" ? "general anomaly view" : "close anomaly view";
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label,
          target: { kind: "anomaly-report-image", rowId, field },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, label);
      updateAnomalyReportRow(
        (reportData.general?.anomalyReport || PEC_ANOMALY_REPORT_DEFAULTS).findIndex((row) => row.id === rowId),
        field,
        url,
      );
      toast.success(`${label} uploaded.`);
    } catch (error) {
      toast.error(getToastErrorMessage(error, `Unable to upload ${label}.`));
    }
  };

  const handleScanPlanPhotoUpload = async (rowId, file) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label: "scan plan photo",
          target: { kind: "scan-plan-image", rowId },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, "scan plan photo");
      updateScanPlan(rowId, "photo", url);
      toast.success("Scan plan photo uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the scan plan photo."));
    }
  };

  const handleGeneralPhotoUpload = async (photoId, file) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label: "photographic details image",
          target: { kind: "general-photo", photoId },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, "photographic details image");
      updateGeneralPhoto(photoId, "photo", url);
      toast.success("Photo uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the photo."));
    }
  };

  const appendPhotosToChecklistItem = (itemId, urls) => {
    setReportData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).map((item) => {
        if (item.id !== itemId) return item;
        const existing = normalizePhotoEntries(item);
        const additions = urls.map((url, idx) => ({
          id: `${Date.now()}-checklist-photo-${idx}`,
          url,
          note: "",
        }));
        return {
          ...item,
          photos: [...existing, ...additions],
          photo: existing[0]?.url || additions[0]?.url || "",
          photoNote: existing[0]?.note || additions[0]?.note || "",
        };
      }),
    }));
  };

  const updateChecklistPhotoEntry = (itemId, photoId, field, value) => {
    setReportData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).map((item) => {
        if (item.id !== itemId) return item;
        const nextPhotos = normalizePhotoEntries(item).map((entry) =>
          entry.id === photoId ? { ...entry, [field]: value } : entry,
        );
        return {
          ...item,
          photos: nextPhotos,
          photo: nextPhotos[0]?.url || "",
          photoNote: nextPhotos[0]?.note || "",
        };
      }),
    }));
  };

  const removeChecklistPhotoEntry = (itemId, photoId) => {
    setReportData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).map((item) => {
        if (item.id !== itemId) return item;
        const nextPhotos = normalizePhotoEntries(item).filter(
          (entry) => entry.id !== photoId,
        );
        return {
          ...item,
          photos: nextPhotos,
          photo: nextPhotos[0]?.url || "",
          photoNote: nextPhotos[0]?.note || "",
        };
      }),
    }));
  };

  const appendPhotosToPipeSupportItem = (itemId, urls) => {
    setReportData((prev) => ({
      ...prev,
      pipeSupports: (prev.pipeSupports || []).map((item) => {
        if (item.id !== itemId) return item;
        const existing = normalizePhotoEntries(item);
        const additions = urls.map((url, idx) => ({
          id: `${Date.now()}-support-photo-${idx}`,
          url,
          note: "",
        }));
        return {
          ...item,
          photos: [...existing, ...additions],
          photo: existing[0]?.url || additions[0]?.url || "",
          photoNote: existing[0]?.note || additions[0]?.note || "",
        };
      }),
    }));
  };

  const updatePipeSupportPhotoEntry = (itemId, photoId, field, value) => {
    setReportData((prev) => ({
      ...prev,
      pipeSupports: (prev.pipeSupports || []).map((item) => {
        if (item.id !== itemId) return item;
        const nextPhotos = normalizePhotoEntries(item).map((entry) =>
          entry.id === photoId ? { ...entry, [field]: value } : entry,
        );
        return {
          ...item,
          photos: nextPhotos,
          photo: nextPhotos[0]?.url || "",
          photoNote: nextPhotos[0]?.note || "",
        };
      }),
    }));
  };

  const removePipeSupportPhotoEntry = (itemId, photoId) => {
    setReportData((prev) => ({
      ...prev,
      pipeSupports: (prev.pipeSupports || []).map((item) => {
        if (item.id !== itemId) return item;
        const nextPhotos = normalizePhotoEntries(item).filter(
          (entry) => entry.id !== photoId,
        );
        return {
          ...item,
          photos: nextPhotos,
          photo: nextPhotos[0]?.url || "",
          photoNote: nextPhotos[0]?.note || "",
        };
      }),
    }));
  };

  const appendPhotosToSpecialConsiderationItem = (itemId, urls) => {
    setReportData((prev) => ({
      ...prev,
      specialConsiderations: (prev.specialConsiderations || []).map((item) => {
        if (item.id !== itemId) return item;
        const existing = normalizePhotoEntries(item);
        const additions = urls.map((url, idx) => ({
          id: `${Date.now()}-special-photo-${idx}`,
          url,
          note: "",
        }));
        return {
          ...item,
          photos: [...existing, ...additions],
          photo: existing[0]?.url || additions[0]?.url || "",
          photoNote: existing[0]?.note || additions[0]?.note || "",
        };
      }),
    }));
  };

  const updateSpecialConsiderationPhotoEntry = (
    itemId,
    photoId,
    field,
    value,
  ) => {
    setReportData((prev) => ({
      ...prev,
      specialConsiderations: (prev.specialConsiderations || []).map((item) => {
        if (item.id !== itemId) return item;
        const nextPhotos = normalizePhotoEntries(item).map((entry) =>
          entry.id === photoId ? { ...entry, [field]: value } : entry,
        );
        return {
          ...item,
          photos: nextPhotos,
          photo: nextPhotos[0]?.url || "",
          photoNote: nextPhotos[0]?.note || "",
        };
      }),
    }));
  };

  const removeSpecialConsiderationPhotoEntry = (itemId, photoId) => {
    setReportData((prev) => ({
      ...prev,
      specialConsiderations: (prev.specialConsiderations || []).map((item) => {
        if (item.id !== itemId) return item;
        const nextPhotos = normalizePhotoEntries(item).filter(
          (entry) => entry.id !== photoId,
        );
        return {
          ...item,
          photos: nextPhotos,
          photo: nextPhotos[0]?.url || "",
          photoNote: nextPhotos[0]?.note || "",
        };
      }),
    }));
  };

  const handleChecklistPhotoUpload = async (itemId, file) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label: "checklist photo",
          target: { kind: "checklist-photo", itemId },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, "checklist photo");
      appendPhotosToChecklistItem(itemId, [url]);
      toast.success("Checklist photo uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the checklist photo."));
    }
  };

  const handleChecklistPhotosUpload = async (itemId, files) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await Promise.all(
          Array.from(files || []).map((file) =>
            queueOfflineUpload({
              file,
              label: "checklist photo",
              target: { kind: "checklist-photo", itemId },
            }),
          ),
        );
        return;
      }
      const urls = await Promise.all(
        Array.from(files || []).map((file) =>
          uploadImageToCloudinary(file, "checklist photo"),
        ),
      );
      appendPhotosToChecklistItem(itemId, urls);
      toast.success("Checklist photos uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the checklist photos."));
    }
  };

  const handlePipeSupportPhotoUpload = async (itemId, file) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label: "pipe support photo",
          target: { kind: "pipe-support-photo", itemId },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, "pipe support photo");
      appendPhotosToPipeSupportItem(itemId, [url]);
      toast.success("Pipe support photo uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the pipe support photo."));
    }
  };

  const handlePipeSupportPhotosUpload = async (itemId, files) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await Promise.all(
          Array.from(files || []).map((file) =>
            queueOfflineUpload({
              file,
              label: "pipe support photo",
              target: { kind: "pipe-support-photo", itemId },
            }),
          ),
        );
        return;
      }
      const urls = await Promise.all(
        Array.from(files || []).map((file) =>
          uploadImageToCloudinary(file, "pipe support photo"),
        ),
      );
      appendPhotosToPipeSupportItem(itemId, urls);
      toast.success("Pipe support photos uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the pipe support photos."));
    }
  };

  const handleSpecialConsiderationPhotoUpload = async (itemId, file) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label: "special consideration photo",
          target: { kind: "special-consideration-photo", itemId },
        });
        return;
      }
      const url = await uploadImageToCloudinary(
        file,
        "special consideration photo",
      );
      appendPhotosToSpecialConsiderationItem(itemId, [url]);
      toast.success("Special consideration photo uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the special consideration photo."));
    }
  };

  const handleSpecialConsiderationPhotosUpload = async (itemId, files) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await Promise.all(
          Array.from(files || []).map((file) =>
            queueOfflineUpload({
              file,
              label: "special consideration photo",
              target: { kind: "special-consideration-photo", itemId },
            }),
          ),
        );
        return;
      }
      const urls = await Promise.all(
        Array.from(files || []).map((file) =>
          uploadImageToCloudinary(file, "special consideration photo"),
        ),
      );
      appendPhotosToSpecialConsiderationItem(itemId, urls);
      toast.success("Special consideration photos uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the special consideration photos."));
    }
  };

  const handleSignoffUpload = async (field, file, label) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label,
          target: { kind: "signoff-image", field },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, label);
      handleChange("signoff", field, url);
      toast.success(`${label} uploaded.`);
    } catch (error) {
      toast.error(getToastErrorMessage(error, `Unable to upload ${label.toLowerCase()}.`));
    }
  };

  const updateObservation = (id, field, value) => {
    setReportData((prev) => ({
      ...prev,
      observations: prev.observations.map((obs) =>
        obs.id === id ? { ...obs, [field]: value } : obs,
      ),
    }));
  };

  const addObservation = () => {
    setReportData((prev) => ({
      ...prev,
      observations: [
        ...prev.observations,
        {
          id: Date.now(),
          title: "",
          refSn: "",
          equipmentId: "",
          equipmentDescription: "",
          pageNo: "",
          description: "",
          photo: "",
          photoNote: "",
        },
      ],
    }));
  };

  const updateChecklistItem = (id, field, value) => {
    setReportData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    }));
  };

  const addChecklistItem = () => {
    setReportData((prev) => ({
      ...prev,
      checklist: [
        ...(prev.checklist || []),
        {
          id: `${Date.now()}-checklist`,
          equipmentId: "",
          equipmentDescription: "",
          anomaly: "No",
          pageNo: "",
          photo: "",
          photoNote: "",
          photos: [],
        },
      ],
    }));
  };

  const removeChecklistItem = (id) => {
    setReportData((prev) => ({
      ...prev,
      checklist: (prev.checklist || []).filter((item) => item.id !== id),
    }));
  };
  const addCustomPipeComponent = (itemId) => {
    const customLabel = window.prompt("Enter the new pipe component");
    const normalized = String(customLabel || "").trim();
    if (!normalized) return;

    setReportData((prev) => {
      const existingCustom = Array.isArray(prev.general?.customPipeComponents)
        ? prev.general.customPipeComponents
        : [];
      const nextCustom = existingCustom.includes(normalized)
        ? existingCustom
        : [...existingCustom, normalized];

      return {
        ...prev,
        general: {
          ...prev.general,
          customPipeComponents: nextCustom,
        },
        checklist: (prev.checklist || []).map((item) =>
          item.id === itemId
            ? { ...item, equipmentDescription: normalized }
            : item,
        ),
      };
    });
  };
  const updatePipeSupportItem = (id, field, value) => {
    setReportData((prev) => ({
      ...prev,
      pipeSupports: (prev.pipeSupports || []).map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    }));
  };
  const addPipeSupportItem = () => {
    setReportData((prev) => ({
      ...prev,
      pipeSupports: [
        ...(prev.pipeSupports || []),
        {
          id: `${Date.now()}-support`,
          equipmentDescription: "",
          anomaly: "N/A.",
          pageNo: "",
          photo: "",
          photoNote: "",
          photos: [],
        },
      ],
    }));
  };
  const removePipeSupportItem = (id) => {
    setReportData((prev) => ({
      ...prev,
      pipeSupports: (prev.pipeSupports || []).filter((item) => item.id !== id),
    }));
  };
  const addCustomPipeSupport = (itemId) => {
    const customLabel = window.prompt("Enter the new pipe support");
    const normalized = String(customLabel || "").trim();
    if (!normalized) return;

    setReportData((prev) => {
      const existingCustom = Array.isArray(prev.general?.customPipeSupports)
        ? prev.general.customPipeSupports
        : [];
      const nextCustom = existingCustom.includes(normalized)
        ? existingCustom
        : [...existingCustom, normalized];

      return {
        ...prev,
        general: {
          ...prev.general,
          customPipeSupports: nextCustom,
        },
        pipeSupports: (prev.pipeSupports || []).map((item) =>
          item.id === itemId
            ? { ...item, equipmentDescription: normalized }
            : item,
        ),
      };
    });
  };
  const updateSpecialConsiderationItem = (id, field, value) => {
    setReportData((prev) => ({
      ...prev,
      specialConsiderations: (prev.specialConsiderations || []).map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    }));
  };
  const addSpecialConsiderationItem = () => {
    setReportData((prev) => ({
      ...prev,
      specialConsiderations: [
        ...(prev.specialConsiderations || []),
        {
          id: `${Date.now()}-special`,
          equipmentDescription: "",
          anomaly: "N/A.",
          pageNo: "NA",
          photo: "",
          photoNote: "",
          photos: [],
        },
      ],
    }));
  };
  const removeSpecialConsiderationItem = (id) => {
    setReportData((prev) => ({
      ...prev,
      specialConsiderations: (prev.specialConsiderations || []).filter(
        (item) => item.id !== id,
      ),
    }));
  };
  const addCustomSpecialConsideration = (itemId) => {
    const customLabel = window.prompt("Enter the new special consideration");
    const normalized = String(customLabel || "").trim();
    if (!normalized) return;

    setReportData((prev) => {
      const existingCustom = Array.isArray(
        prev.general?.customSpecialConsiderations,
      )
        ? prev.general.customSpecialConsiderations
        : [];
      const nextCustom = existingCustom.includes(normalized)
        ? existingCustom
        : [...existingCustom, normalized];

      return {
        ...prev,
        general: {
          ...prev.general,
          customSpecialConsiderations: nextCustom,
        },
        specialConsiderations: (prev.specialConsiderations || []).map((item) =>
          item.id === itemId
            ? { ...item, equipmentDescription: normalized }
            : item,
        ),
      };
    });
  };
  const pipeComponentOptions = [
    ...PIPE_COMPONENT_OPTIONS,
    ...((Array.isArray(reportData?.general?.customPipeComponents)
      ? reportData.general.customPipeComponents
      : []
    ).filter((option) => option && !PIPE_COMPONENT_OPTIONS.includes(option))),
    ADD_PIPE_COMPONENT_OPTION,
  ];
  const pipeSupportOptions = [
    ...PIPE_SUPPORT_OPTIONS,
    ...((Array.isArray(reportData?.general?.customPipeSupports)
      ? reportData.general.customPipeSupports
      : []
    ).filter((option) => option && !PIPE_SUPPORT_OPTIONS.includes(option))),
    ADD_PIPE_SUPPORT_OPTION,
  ];
  const specialConsiderationOptions = [
    ...SPECIAL_CONSIDERATION_OPTIONS,
    ...((Array.isArray(reportData?.general?.customSpecialConsiderations)
      ? reportData.general.customSpecialConsiderations
      : []
    ).filter(
      (option) => option && !SPECIAL_CONSIDERATION_OPTIONS.includes(option),
    )),
    ADD_SPECIAL_CONSIDERATION_OPTION,
  ];

  const removeObservation = (id) => {
    setReportData((prev) => ({
      ...prev,
      observations: prev.observations.filter((obs) => obs.id !== id),
    }));
  };

  const addCustomSection = () => {
    const newSection = {
      id: `${Date.now()}`,
      title: "",
      content: "",
    };
    setReportData((prev) => ({
      ...prev,
      customSections: [...(prev.customSections || []), newSection],
    }));
  };

  const updateCustomSection = (id, field, value) => {
    setReportData((prev) => ({
      ...prev,
      customSections: (prev.customSections || []).map((section) =>
        section.id === id ? { ...section, [field]: value } : section,
      ),
    }));
  };

  const removeCustomSection = (id) => {
    setReportData((prev) => ({
      ...prev,
      customSections: (prev.customSections || []).filter(
        (section) => section.id !== id,
      ),
    }));
  };

  const addTieInGroup = () => {
    const tieInName = `TIE-${reportData.utm.length + 1}`;
    setReportData((prev) => ({
      ...prev,
      utm: [
        ...prev.utm,
        {
          id: tieInName,
          tieIn: tieInName,
          points: Array.from({ length: 6 }, (_, idx) => ({
            id: `${Date.now()}-${tieInName}-${idx}`,
            point: idx + 1,
            nominal: "",
            add: "",
            min: "",
            observation: "",
          })),
        },
      ],
    }));
  };

  const removeTieInGroup = (id) => {
    setReportData((prev) => ({
      ...prev,
      utm: prev.utm.filter((g) => g.id !== id),
    }));
  };

  const addUTPoint = (groupId) => {
    setReportData((prev) => ({
      ...prev,
      utm: prev.utm.map((g) =>
        g.id === groupId
          ? {
            ...g,
            points: [
              ...g.points,
              {
                id: `${Date.now()}-${groupId}-${g.points.length + 1}`,
                point: g.points.length + 1,
                nominal: "",
                add: "",
                min: "",
                observation: "",
              },
            ],
          }
          : g,
      ),
    }));
  };

  const removeUTPoint = (groupId, pointId) => {
    setReportData((prev) => ({
      ...prev,
      utm: prev.utm.map((g) =>
        g.id === groupId
          ? { ...g, points: g.points.filter((p) => p.id !== pointId) }
          : g,
      ),
    }));
  };

  const updateUTPoint = (groupId, pointId, field, value) => {
    setReportData((prev) => ({
      ...prev,
      utm: prev.utm.map((g) =>
        g.id === groupId
          ? {
            ...g,
            points: g.points.map((p) =>
              p.id === pointId ? { ...p, [field]: value } : p,
            ),
          }
          : g,
      ),
    }));
  };

  const asText = (value) => {
    if (value === null || value === undefined) return "";
    return typeof value === "string" ? value : String(value);
  };

  const buildFirestoreReportPayload = (statusOverride) => {
    const g = reportData?.general || {};
    const i = reportData?.inspection || {};
    const s = reportData?.signoff || {};
    const observations = Array.isArray(reportData?.observations)
      ? reportData.observations.map((obs, idx) => ({
        id: asText(obs?.id || `${Date.now()}-${idx}`),
        title: asText(obs?.title),
        refSn: asText(obs?.refSn),
        equipmentId: asText(obs?.equipmentId),
        equipmentDescription: asText(obs?.equipmentDescription),
        pageNo: asText(obs?.pageNo),
        description: asText(obs?.description),
        photo: asText(obs?.photo),
        photoNote: asText(obs?.photoNote),
      }))
      : [];
    const checklist = Array.isArray(reportData?.checklist)
      ? reportData.checklist.map((item, idx) => ({
        id: asText(item?.id || `${Date.now()}-checklist-${idx}`),
        equipmentId: asText(item?.equipmentId),
        equipmentDescription: asText(item?.equipmentDescription),
        anomaly: asText(item?.anomaly || "No"),
        pageNo: asText(item?.pageNo),
        photo: asText(item?.photo),
        photoNote: asText(item?.photoNote),
        photos: Array.isArray(item?.photos)
          ? item.photos.map((entry, photoIdx) => ({
            id: asText(entry?.id || `${Date.now()}-checklist-photo-${photoIdx}`),
            url: asText(entry?.url || entry?.photo),
            note: asText(entry?.note),
          }))
          : [],
      }))
      : [];
    const pipeSupports = Array.isArray(reportData?.pipeSupports)
      ? reportData.pipeSupports.map((item, idx) => ({
        id: asText(item?.id || `${Date.now()}-support-${idx}`),
        equipmentDescription: asText(item?.equipmentDescription),
        anomaly: asText(item?.anomaly || "N/A."),
        pageNo: asText(item?.pageNo),
        photo: asText(item?.photo),
        photoNote: asText(item?.photoNote),
        photos: Array.isArray(item?.photos)
          ? item.photos.map((entry, photoIdx) => ({
            id: asText(entry?.id || `${Date.now()}-support-photo-${photoIdx}`),
            url: asText(entry?.url || entry?.photo),
            note: asText(entry?.note),
          }))
          : [],
      }))
      : [];
    const specialConsiderations = Array.isArray(reportData?.specialConsiderations)
      ? reportData.specialConsiderations.map((item, idx) => ({
        id: asText(item?.id || `${Date.now()}-special-${idx}`),
        equipmentDescription: asText(item?.equipmentDescription),
        anomaly: asText(item?.anomaly || "N/A."),
        pageNo: asText(item?.pageNo || "NA"),
        photo: asText(item?.photo),
        photoNote: asText(item?.photoNote),
        photos: Array.isArray(item?.photos)
          ? item.photos.map((entry, photoIdx) => ({
            id: asText(entry?.id || `${Date.now()}-special-photo-${photoIdx}`),
            url: asText(entry?.url || entry?.photo),
            note: asText(entry?.note),
          }))
          : [],
      }))
      : [];
    const utm = Array.isArray(reportData?.utm)
      ? reportData.utm.map((group, gIdx) => ({
        id: asText(group?.id || `G-${gIdx + 1}`),
        tieIn: asText(group?.tieIn || `G-${gIdx + 1}`),
        points: Array.isArray(group?.points)
          ? group.points.map((p, pIdx) => ({
            id: asText(p?.id || `${Date.now()}-${gIdx}-${pIdx}`),
            point:
              typeof p?.point === "number" && Number.isFinite(p.point)
                ? p.point
                : pIdx + 1,
            nominal: asText(p?.nominal),
            add: asText(p?.add),
            min: asText(p?.min),
            observation: asText(p?.observation),
          }))
          : [],
      }))
      : [];
    const customSections = Array.isArray(reportData?.customSections)
      ? reportData.customSections.map((section, idx) => ({
        id: asText(section?.id || `${Date.now()}-${idx}`),
        title: asText(section?.title),
        content: asText(section?.content),
      }))
      : [];

    return {
      type: asText(reportData?.type || "Visual"),
      reportId: asText(projectDocId || g.projectId || ""),
      status: asText(statusOverride || reportData?.status || "Draft"),
      general: {
        client: asText(g.client),
        platform: asText(g.platform),
        tag: asText(g.tag),
        reportNum: asText(g.reportNum),
        date: asText(g.date),
        equipment: asText(g.equipment),
        equipmentDetails: Object.fromEntries(
          Object.keys(PEC_GENERAL_INFORMATION_DEFAULTS.equipmentDetails).map(
            (field) => [field, asText(g.equipmentDetails?.[field])],
          ),
        ),
        systemSettings: Object.fromEntries(
          Object.keys(PEC_GENERAL_INFORMATION_DEFAULTS.systemSettings).map(
            (field) => [field, asText(g.systemSettings?.[field])],
          ),
        ),
        componentDetails: Object.fromEntries(
          Object.keys(PEC_GENERAL_INFORMATION_DEFAULTS.componentDetails).map(
            (field) => [field, asText(g.componentDetails?.[field])],
          ),
        ),
        inspectionResult: Object.fromEntries(
          Object.keys(PEC_GENERAL_INFORMATION_DEFAULTS.inspectionResult).map(
            (field) => [field, asText(g.inspectionResult?.[field])],
          ),
        ),
        note: asText(g.note || PEC_GENERAL_INFORMATION_DEFAULTS.note),
        anomalyGuide: {
          rows: (Array.isArray(g.anomalyGuide?.rows)
            ? g.anomalyGuide.rows
            : PEC_ANOMALY_GUIDE_DEFAULTS.rows
          ).map((row) => ({
            damageClass: asText(row.damageClass),
            classification: asText(row.classification),
            generalDescription: asText(row.generalDescription),
            action: asText(row.action),
            color: asText(row.color),
          })),
          note: asText(g.anomalyGuide?.note || PEC_ANOMALY_GUIDE_DEFAULTS.note),
        },
        wallThicknessSummary: (Array.isArray(g.wallThicknessSummary)
          ? g.wallThicknessSummary
          : PEC_WALL_THICKNESS_SUMMARY_DEFAULTS
        ).map((row) => ({
          anomalyNumber: asText(row.anomalyNumber),
          component: asText(row.component),
          size: asText(row.size),
          minMeasuredThickness: asText(row.minMeasuredThickness),
          acceptableWallThickness: asText(row.acceptableWallThickness),
          nominalWallThickness: asText(row.nominalWallThickness),
          remarks: asText(row.remarks),
        })),
        scanSummary: {
          measurementDetails: (Array.isArray(g.scanSummary?.measurementDetails)
            ? g.scanSummary.measurementDetails
            : PEC_SCAN_MEASUREMENT_DEFAULTS
          ).map((row) => ({
            zoneNo: asText(row.zoneNo),
            component: asText(row.component),
            componentSize: asText(row.componentSize),
            scanMeasurements: asText(row.scanMeasurements),
            anomalyNo: asText(row.anomalyNo),
          })),
          scanDetails: (Array.isArray(g.scanSummary?.scanDetails)
            ? g.scanSummary.scanDetails
            : PEC_SCAN_DETAIL_DEFAULTS
          ).map((row) => ({
            zoneNumber: asText(row.zoneNumber),
            axialSize: asText(row.axialSize),
            circumferentialSize: asText(row.circumferentialSize),
            axialLocation: asText(row.axialLocation),
            circumferentialLocation: asText(row.circumferentialLocation),
            nominalThickness: asText(row.nominalThickness),
            corrosionAllowance: asText(row.corrosionAllowance),
            minWallThickness: asText(row.minWallThickness),
            maxWallThickness: asText(row.maxWallThickness),
            averageThickness: asText(row.averageThickness),
            diminution: asText(row.diminution),
            percentDiminution: asText(row.percentDiminution),
            result: asText(row.result),
          })),
        },
        pipingChecklist: (Array.isArray(g.pipingChecklist)
          ? g.pipingChecklist
          : PEC_PIPING_CHECKLIST_DEFAULTS
        ).map((row, index) => ({
          id: asText(row.id || `piping-check-${index + 1}`),
          number: index + 1,
          section: asText(row.section),
          description: asText(row.description),
          status: asText(row.status),
          remarks: asText(row.remarks),
        })),
        anomalyReport: (Array.isArray(g.anomalyReport)
          ? g.anomalyReport
          : PEC_ANOMALY_REPORT_DEFAULTS
        ).map((row, index) => ({
          id: asText(row.id || `anomaly-report-${index + 1}`),
          anomalyNumber: asText(row.anomalyNumber),
          damageClass: asText(row.damageClass),
          component: asText(row.component),
          comment: asText(row.comment),
          recommendation: asText(row.recommendation),
          generalViewImage: asText(row.generalViewImage),
          closeViewImage: asText(row.closeViewImage),
        })),
        scanPlans: (Array.isArray(g.scanPlans)
          ? g.scanPlans
          : PEC_SCAN_PLAN_DEFAULTS
        ).map((plan, index) => ({
          id: asText(plan.id || `scan-plan-${index + 1}`),
          name: asText(plan.name),
          geometry: asText(plan.geometry),
          material: asText(plan.material),
          dimensions: asText(plan.dimensions),
          nominalWallThickness: asText(plan.nominalWallThickness),
          coatingInsulation: asText(plan.coatingInsulation),
          jacketMaterial: asText(plan.jacketMaterial),
          jacketThickness: asText(plan.jacketThickness),
          wiremeshReinforcementBar: asText(plan.wiremeshReinforcementBar),
          photo: asText(plan.photo),
        })),
        scanDataPhoto: asText(g.scanDataPhoto),
        scanData: {
          ...Object.fromEntries(
            Object.keys(PEC_SCAN_DATA_DEFAULTS).filter((field) => field !== "measurements").map((field) => [field, asText(g.scanData?.[field] ?? PEC_SCAN_DATA_DEFAULTS[field])]),
          ),
          measurements: (Array.isArray(g.scanData?.measurements)
            ? g.scanData.measurements
            : PEC_SCAN_DATA_DEFAULTS.measurements
          ).map((row, index) => ({
            id: asText(row.id || `scan-data-row-${index + 1}`),
            zone: asText(row.zone),
            scanAreaLength: asText(row.scanAreaLength),
            scanAreaCircumference: asText(row.scanAreaCircumference),
            nominalThickness: asText(row.nominalThickness),
            corrosionAllowance: asText(row.corrosionAllowance),
            minThickness: asText(row.minThickness),
            averageMinThickness: asText(row.averageMinThickness),
            circumferentialLocation: asText(row.circumferentialLocation),
            axialLocation: asText(row.axialLocation),
            maxThickness: asText(row.maxThickness),
            averageThickness: asText(row.averageThickness),
          })),
        },
        customPipeComponents: Array.isArray(g.customPipeComponents)
          ? g.customPipeComponents
            .map((item) => asText(item))
            .filter(Boolean)
          : [],
        customPipeSupports: Array.isArray(g.customPipeSupports)
          ? g.customPipeSupports
            .map((item) => asText(item))
            .filter(Boolean)
          : [],
        customSpecialConsiderations: Array.isArray(
          g.customSpecialConsiderations,
        )
          ? g.customSpecialConsiderations
            .map((item) => asText(item))
            .filter(Boolean)
          : [],
        diagramImage: asText(g.diagramImage),
        diagramImageNote: asText(g.diagramImageNote),
        pidImage: asText(g.pidImage),
        pidImageNote: asText(g.pidImageNote),
        isoImage: asText(g.isoImage),
        isoImageNote: asText(g.isoImageNote),
        equipmentCalibrationCertificate: asText(g.equipmentCalibrationCertificate),
        equipmentCalibrationCertificateNote: asText(g.equipmentCalibrationCertificateNote),
        inspectorCertificate: asText(g.inspectorCertificate),
        inspectorCertificateNote: asText(g.inspectorCertificateNote),
        inspectedEquipmentImage: asText(g.inspectedEquipmentImage),
        inspectedEquipmentImageNote: asText(g.inspectedEquipmentImageNote),
        generalPhotos: normalizeGeneralPhotos(g.generalPhotos).map((photo) => ({
          id: asText(photo.id),
          photo: asText(photo.photo),
          caption: asText(photo.caption),
        })),
        projectId: asText(projectDocId || g.projectId || ""),
        projectDocId: asText(g.projectDocId || projectDocId || ""),
        inspectionType: asText(g.inspectionType),
        inspectionTypeName: asText(g.inspectionTypeName),
        inspectionTypeCode: asText(g.inspectionTypeCode),
        projectName: asText(g.projectName),
        clientLogo: asText(g.clientLogo),
        locationId: asText(g.locationId),
        locationLogo: asText(g.locationLogo),
        supervisorName: asText(g.supervisorName || g.assignedSupervisorName),
        assignedSupervisorName: asText(
          g.assignedSupervisorName || g.supervisorName,
        ),
        material: asText(g.material),
        utEquipment: asText(g.utEquipment),
        utSerial: asText(g.utSerial),
        utProbe: asText(g.utProbe),
        testTemp: asText(g.testTemp),
        materialSize: asText(g.materialSize),
        calibrationDate: asText(g.calibrationDate),
        couplant: asText(g.couplant),
        inspectBy: asText(g.inspectBy),
        contract: asText(g.contract),
        coordinator: asText(g.coordinator),
        pidNumber: asText(g.pidNumber),
        procedure: asText(g.procedure),
        testCode: asText(g.testCode),
        criteria: asText(g.criteria),
      },
      inspection: {
        scope: asText(i.scope),
        method: asText(i.method),
        findings: asText(i.findings),
        corrosion: asText(i.corrosion),
        defects: asText(i.defects),
        recommendations: asText(i.recommendations),
        conclusion: asText(i.conclusion),
        schematicTitle: asText(i.schematicTitle),
        schematicSubtitle: asText(i.schematicSubtitle),
        schematicNotes: asText(i.schematicNotes),
        pidTitle: asText(i.pidTitle),
        pipeSupportNotes:
          asText(i.pipeSupportNotes || i.finalNotes) ||
          "Inspected for mechanical damage, sagging, distortion, coating failure, corrosion, pitting, cracks in welds, vibration, corrosion under pipe supports, etc. as applicable.",
        specialConsiderationNotes:
          asText(i.specialConsiderationNotes) ||
          "Inspected for signs of leakage, mechanical damage, coating failure, corrosion, pitting, cracks in welds, vibration, etc. as applicable.",
      },
      observations,
      checklist,
      pipeSupports,
      specialConsiderations,
      utm,
      signoff: {
        inspector: asText(s.inspector || user?.displayName || ""),
        reviewer: asText(s.reviewer),
        manager: asText(s.manager),
        inspectorQualification: asText(s.inspectorQualification),
        reviewerQualification: asText(s.reviewerQualification),
        managerQualification: asText(s.managerQualification),
        inspectorSignature: asText(s.inspectorSignature),
        reviewerSignature: asText(s.reviewerSignature),
        managerSignature: asText(s.managerSignature),
      },
      customSections,
      referenceDocuments: (
        reportData?.referenceDocuments || PEC_REFERENCE_DOCUMENT_ROWS
      ).map((row) => ({
        description: asText(row?.description),
        reference: asText(row?.reference),
      })),
      inspectionCriteria: (
        reportData?.inspectionCriteria || PEC_INSPECTION_CRITERIA_ROWS
      ).map((row) => ({
        standard: asText(row?.standard),
        description: asText(row?.description),
      })),
      timestamp: new Date().toISOString(),
    };
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      let resolvedProjectId =
        projectDocId ||
        reportData?.general?.projectDocId ||
        location.state?.preFill?.id ||
        "";
      if (!resolvedProjectId && reportData?.general?.projectId) {
        const projectLookup = query(
          collection(db, "projects"),
          where("projectId", "==", reportData.general.projectId),
          limit(1),
        );
        const projectSnapshot = await getDocs(projectLookup);
        if (!projectSnapshot.empty) {
          resolvedProjectId = projectSnapshot.docs[0].id;
          setProjectDocId(resolvedProjectId);
        }
      }
      if (!resolvedProjectId) {
        throw new Error("Project reference missing.");
      }

      const assignedInspectorName =
        reportData?.general?.inspectorName ||
        reportData?.signoff?.inspector ||
        location.state?.preFill?.inspectorName ||
        user?.displayName ||
        "Inspector";
      const currentStatus = String(reportData?.status || "").trim();
      const prefillStatus = String(location.state?.preFill?.status || "").trim();
      const shouldPreserveForwardedStatus =
        Boolean(location.state?.preFill?.preserveForwardedStatusOnSave) ||
        currentStatus
          .toLowerCase()
          .startsWith("passed and forwarded") ||
        prefillStatus
          .toLowerCase()
          .startsWith("passed and forwarded");
      const saveStatus =
        user?.role === "Internal_Reviewer"
          ? "internal Review in progress"
          : shouldPreserveForwardedStatus
            ? currentStatus || prefillStatus
            : `In Progress - Report With ${assignedInspectorName}`;
      const payload = buildFirestoreReportPayload(saveStatus);
      await setDoc(
        doc(db, "projects", resolvedProjectId),
        {
          report: payload,
          status: payload.status,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      setReportData((prev) => ({ ...prev, status: saveStatus }));
      toast.success("Report saved.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to save the Report report."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendForConfirmation = async () => {
    setIsSaving(true);
    try {
      let resolvedProjectId =
        projectDocId ||
        reportData?.general?.projectDocId ||
        location.state?.preFill?.id ||
        "";
      if (!resolvedProjectId && reportData?.general?.projectId) {
        const projectLookup = query(
          collection(db, "projects"),
          where("projectId", "==", reportData.general.projectId),
          limit(1),
        );
        const projectSnapshot = await getDocs(projectLookup);
        if (!projectSnapshot.empty) {
          resolvedProjectId = projectSnapshot.docs[0].id;
          setProjectDocId(resolvedProjectId);
        }
      }
      if (!resolvedProjectId) {
        throw new Error("Project reference missing.");
      }

      const assignedSupervisorName =
        reportData?.general?.supervisorName ||
        location.state?.preFill?.supervisorName ||
        "Lead Inspector";
      const currentStatus = String(reportData?.status || "").trim();
      const prefillStatus = String(location.state?.preFill?.status || "").trim();
      const shouldPreserveForwardedStatus =
        Boolean(location.state?.preFill?.preserveForwardedStatusOnSave) ||
        currentStatus
          .toLowerCase()
          .startsWith("passed and forwarded") ||
        prefillStatus
          .toLowerCase()
          .startsWith("passed and forwarded");
      const pendingConfirmationStatus =
        user?.role === "Internal_Reviewer"
          ? "internal Review in progress"
          : shouldPreserveForwardedStatus
            ? currentStatus || prefillStatus
            : `Pending Confirmation- Report With ${assignedSupervisorName}`;
      const payload = buildFirestoreReportPayload(pendingConfirmationStatus);
      await setDoc(
        doc(db, "projects", resolvedProjectId),
        {
          report: payload,
          status: payload.status,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      setReportData((prev) => ({ ...prev, status: pendingConfirmationStatus }));
      toast.success("Report sent for confirmation.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to send the report for confirmation."));
    } finally {
      setIsSaving(false);
    }
  };

  const populatedObservations = (reportData?.observations || []).filter((obs) =>
    [
      obs.title,
      obs.refSn,
      obs.equipmentId,
      obs.equipmentDescription,
      obs.pageNo,
      obs.description,
      obs.photo,
      obs.photoNote,
    ].some((value) => String(value || "").trim()),
  );

  if (reportMode) {
    return (
      <PecWebView
        reportData={reportData}
        companyLogo={companyLogo}
        onBack={() => setReportMode(false)}
      />
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-200">
      {!hideControls && <Navbar />}
      <div className="flex flex-1">
        {!hideControls && <Sidebar />}
        <main
          className={`flex-1 p-4 sm:p-6 lg:p-8 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-slate-900/50 via-slate-950 to-slate-950 ${hideControls ? "" : "ml-16 lg:ml-64"
            }`}
        >
          <div className="max-w-5xl mx-auto">
            <header className="flex justify-between items-center mb-8 bg-slate-900/40 p-6 rounded-sm border border-slate-800">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => navigate(-1)}
                  className="p-2 bg-slate-950 border border-slate-800 rounded-lg hover:text-orange-500 transition-colors"
                >
                  <ChevronLeft size={20} />
                </button>
                <h1 className="text-2xl font-bold uppercase tracking-tighter flex items-center gap-2">
                  <ShieldCheck className="text-orange-500" /> PULSED EDDY CURRENT (PEC) INSPECTION
                </h1>
              </div>
              <div className="flex items-center gap-3">
                {canSendForConfirmation &&
                  !hideSaveReportButton &&
                  !String(reportData.status || "").startsWith(
                    "Pending Confirmation",
                  ) && (
                    <button
                      onClick={handleSendForConfirmation}
                      disabled={isSaving}
                      className="bg-orange-600 px-5 py-2 rounded-sm text-xs font-bold uppercase tracking-widest text-white hover:bg-orange-700 transition-colors disabled:opacity-60"
                    >
                      {String(reportData.status || "").startsWith(
                        "Returned for correction",
                      )
                        ? "Resend"
                        : user?.role === "Inspector"
                          ? "Send For Confirmation"
                          : "SAVE REPORT"}
                    </button>
                  )}
                <button
                  onClick={() => setReportMode(true)}
                  className="bg-slate-800 px-5 py-2 rounded-sm text-xs font-bold uppercase tracking-widest text-white hover:bg-slate-700 transition-colors"
                >
                  Preview Web Report
                </button>
              </div>
            </header>

            <div className="bg-slate-900/40 p-8 rounded-sm border border-slate-800 backdrop-blur-md space-y-8">
              {/*<section className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                  Table of Contents
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] table-fixed border-collapse text-xs text-slate-200">
                    <thead className="bg-slate-700 text-white">
                      <tr>
                        <th className="w-[7%] border border-slate-500 p-2">SN</th>
                        <th className="w-[53%] border border-slate-500 p-2 text-center">Description</th>
                        <th className="w-[22%] border border-slate-500 p-2 text-center">Required Yes/No</th>
                        <th className="w-[18%] border border-slate-500 p-2 text-center">Page No</th>
                      </tr>
                    </thead>
                    <tbody>
                      {buildPecTocRows(reportData.general?.anomalyReport?.length || 1, reportData.general?.scanPlans?.length || 1).map((row) => (
                        <tr key={row.sn}>
                          <td className="border border-slate-700 p-2 text-center">{row.sn}</td>
                          <td className="border border-slate-700 p-2">{row.description}</td>
                          <td className="border border-slate-700 p-2 text-center">{row.required}</td>
                          <td className="border border-slate-700 p-2 text-center">{row.page}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>*/}



               <section className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                  Inspection Standard / Criteria
                </h2>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {(reportData.inspectionCriteria || PEC_INSPECTION_CRITERIA_ROWS).map(
                    (row, index) => (
                      <React.Fragment key={`criteria-${index}`}>
                        <InputField
                          label={row.standard || `Inspection Standard ${index + 1}`}
                          value={row.standard || ""}
                          onChange={(value) =>
                            updateReferenceTableRow(
                              "inspectionCriteria",
                              index,
                              "standard",
                              value,
                            )
                          }
                          required
                        />
                        <InputField
                          label={`Criteria: ${row.standard || index + 1}`}
                          value={row.description || ""}
                          onChange={(value) =>
                            updateReferenceTableRow(
                              "inspectionCriteria",
                              index,
                              "description",
                              value,
                            )
                          }
                          required
                        />
                      </React.Fragment>
                    ),
                  )}
                </div>
              </section>

              <section className="space-y-4" id="toc-introduction">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  General Information
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  <InputField
                    label="Client"
                    value={reportData.general.client}
                    onChange={(v) => handleChange("general", "client", v)}
                    required
                  />
                  <InputField
                    label="Platform/Location"
                    value={reportData.general.platform}
                    onChange={(v) => handleChange("general", "platform", v)}
                    required
                  />
                  <InputField
                    label="Equipment"
                    value={reportData.general.equipment}
                    onChange={(v) => handleChange("general", "equipment", v)}
                    required
                  />
                  <InputField
                    label="Tag Number"
                    value={reportData.general.tag}
                    onChange={(v) => handleChange("general", "tag", v)}
                    required
                  />
                  <InputField
                    label="Report Number"
                    value={reportData.general.reportNum}
                    onChange={(v) => handleChange("general", "reportNum", v)}
                    required
                  />
                  <InputField
                    label="Inspection Date"
                    type="date"
                    value={reportData.general.date}
                    onChange={(v) => handleChange("general", "date", v)}
                    required
                  />
                </div>
                <div className="space-y-6">
                  {PEC_GENERAL_INFORMATION_GROUPS.map((group) => (
                    <section key={group.key} className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.25em] text-orange-400">
                        {group.title}
                      </h3>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {group.fields.map(([field, label, multiline]) =>
                          multiline ? (
                            <TextArea
                              key={`${group.key}-${field}`}
                              label={label}
                              value={reportData.general[group.key]?.[field] || ""}
                              onChange={(value) => handleGeneralGroupChange(group.key, field, value)}
                            />
                          ) : (
                            <InputField
                              key={`${group.key}-${field}`}
                              label={label}
                              value={reportData.general[group.key]?.[field] || ""}
                              onChange={(value) => handleGeneralGroupChange(group.key, field, value)}
                            />
                          ),
                        )}
                      </div>
                    </section>
                  ))}
                  <TextArea
                    label="PEC Inspection Note"
                    value={reportData.general.note || ""}
                    onChange={(value) => handleChange("general", "note", value)}
                  />
                </div>
              </section>
              <section className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                  Reference Documents / Work Instruction
                </h2>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {(reportData.referenceDocuments || PEC_REFERENCE_DOCUMENT_ROWS).map(
                    (row, index) => (
                      <InputField
                        key={`reference-${index}`}
                        label={row.description || `Reference Document ${index + 1}`}
                        value={row.reference || ""}
                        onChange={(value) =>
                          updateReferenceTableRow(
                            "referenceDocuments",
                            index,
                            "reference",
                            value,
                          )
                        }
                        required
                      />
                    ),
                  )}
                </div>
              </section>
              <section className="space-y-4" id="toc-summary">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  Report Narrative
                </h2>
                <div className="grid grid-cols-1 gap-6">
                  {/**<TextArea
                    label="1.0 Introduction"
                    value={reportData.inspection.scope}
                    onChange={(v) => handleChange("inspection", "scope", v)}
                    required
                  />*/}
                  <TextArea
                    label="2.0 Executive Summary"
                    value={reportData.inspection.findings}
                    onChange={(v) => handleChange("inspection", "findings", v)}
                    required
                  />

                </div>
              </section>

              <section className="hidden space-y-4" id="toc-checklist">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                    3.0 Inspection Findings
                  </h2>
                </div>
                <div className="space-y-4">
                  {(reportData.checklist || []).map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          Component {idx + 1}
                        </p>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={addChecklistItem}
                            className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700"
                          >
                            Add More
                          </button>
                          {(reportData.checklist || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeChecklistItem(item.id)}
                              className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                            Component
                          </label>
                          <select
                            value={item.equipmentDescription || ""}
                            onChange={(e) => {
                              if (e.target.value === ADD_PIPE_COMPONENT_OPTION) {
                                addCustomPipeComponent(item.id);
                                return;
                              }
                              updateChecklistItem(
                                item.id,
                                "equipmentDescription",
                                e.target.value,
                              );
                            }}
                            className="bg-slate-950 border border-slate-800 p-3 rounded-sm text-sm text-white focus:border-orange-500 outline-none transition-all"
                          >
                            <option value="">Select component</option>
                            {pipeComponentOptions.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        </div>
                        <InputField
                          label="Photos #"
                          value={item.pageNo || ""}
                          onChange={(v) => updateChecklistItem(item.id, "pageNo", v)}
                        />
                      </div>
                      <TextArea
                        label="Observations"
                        value={item.anomaly || ""}
                        onChange={(v) => updateChecklistItem(item.id, "anomaly", v)}
                        required
                      />
                      <div className="grid grid-cols-1 gap-4">
                        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                            Photos
                          </label>
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 border border-slate-800 text-xs font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                              <Camera size={14} /> Upload Photos
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  const files = e.target.files;
                                  if (!files?.length) return;
                                  handleChecklistPhotosUpload(item.id, files);
                                }}
                              />
                            </label>
                            {normalizePhotoEntries(item).length ? (
                              <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                                {normalizePhotoEntries(item).length} photo(s) attached
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-500 uppercase tracking-widest">
                                No photo uploaded
                              </span>
                            )}
                          </div>
                          {normalizePhotoEntries(item).length ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {normalizePhotoEntries(item).map((entry, photoIdx) => (
                                <div
                                  key={entry.id}
                                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-3"
                                >
                                  <img
                                    src={entry.url}
                                    alt={`Checklist ${photoIdx + 1}`}
                                    className="h-40 w-full rounded-lg object-cover bg-white"
                                  />
                                  <TextArea
                                    label={`Photo Note ${photoIdx + 1}`}
                                    value={entry.note || ""}
                                    onChange={(v) =>
                                      updateChecklistPhotoEntry(
                                        item.id,
                                        entry.id,
                                        "note",
                                        v,
                                      )
                                    }
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeChecklistPhotoEntry(item.id, entry.id)
                                    }
                                    className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                                  >
                                    Remove Photo
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="hidden space-y-4" id="toc-pipe-supports">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                    4.0 UTM Readings
                  </h2>
                  <button
                    type="button"
                    onClick={addTieInGroup}
                    className="rounded-sm border border-orange-500 bg-orange-600 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700"
                  >
                    Add TML
                  </button>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <InputField
                      label="Location"
                      value={reportData.general.platform || ""}
                      onChange={(v) => handleChange("general", "platform", v)}
                    />
                    <InputField
                      label="Date Inspected"
                      type="date"
                      value={reportData.general.date || ""}
                      onChange={(v) => handleChange("general", "date", v)}
                    />
                    <InputField
                      label="UT Equipment"
                      value={reportData.general.utEquipment || ""}
                      onChange={(v) => handleChange("general", "utEquipment", v)}
                    />
                    <InputField
                      label="Calibration Date"
                      type="date"
                      value={reportData.general.calibrationDate || ""}
                      onChange={(v) =>
                        handleChange("general", "calibrationDate", v)
                      }
                    />
                    <InputField
                      label="Equipment Serial No."
                      value={reportData.general.utSerial || ""}
                      onChange={(v) => handleChange("general", "utSerial", v)}
                    />
                    <InputField
                      label="Couplant Used"
                      value={reportData.general.couplant || ""}
                      onChange={(v) => handleChange("general", "couplant", v)}
                    />
                    <InputField
                      label="UT Probe: Dia/MHz/Type"
                      value={reportData.general.utProbe || ""}
                      onChange={(v) => handleChange("general", "utProbe", v)}
                    />
                    <InputField
                      label="Name of Inspectors"
                      value={reportData.general.inspectBy || ""}
                      onChange={(v) => handleChange("general", "inspectBy", v)}
                    />
                    <InputField
                      label="Test Temperature"
                      value={reportData.general.testTemp || ""}
                      onChange={(v) => handleChange("general", "testTemp", v)}
                    />
                    <InputField
                      label="Inspector Qualification"
                      value={reportData.signoff.inspectorQualification || ""}
                      onChange={(v) =>
                        handleChange("signoff", "inspectorQualification", v)
                      }
                    />
                  </div>
                </div>
                <div className="space-y-4">
                  {(reportData.utm || []).map((group, idx) => (
                    <div
                      key={group.id}
                      className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          TML Group {idx + 1}
                        </p>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => addUTPoint(group.id)}
                            className="text-[10px] font-bold uppercase tracking-widest text-orange-400 hover:text-orange-300"
                          >
                            Add Row
                          </button>
                          {(reportData.utm || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeTieInGroup(group.id)}
                              className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                      <InputField
                        label="TML"
                        value={group.tieIn || ""}
                        onChange={(v) =>
                          setReportData((prev) => ({
                            ...prev,
                            utm: prev.utm.map((entry) =>
                              entry.id === group.id
                                ? { ...entry, tieIn: v }
                                : entry,
                            ),
                          }))
                        }
                      />
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse">
                          <thead>
                            <tr>
                              <th className="border border-slate-700 bg-slate-900 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-white">
                                UT Probe Position
                              </th>
                              <th className="border border-slate-700 bg-slate-900 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-white">
                                Max Thickness (MM)
                              </th>
                              <th className="border border-slate-700 bg-slate-900 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-white">
                                Min Thickness (MM)
                              </th>
                              <th className="border border-slate-700 bg-slate-900 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-white">
                                Nominal Thickness (From Pipe Table)
                              </th>
                              <th className="border border-slate-700 bg-slate-900 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-white">
                                Observation
                              </th>
                              <th className="border border-slate-700 bg-slate-900 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-white">
                                Action
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {(group.points || []).map((point) => (
                              <tr key={point.id}>
                                <td className="border border-slate-800 p-2">
                                  <InlineField
                                    value={point.point}
                                    onChange={(v) =>
                                      updateUTPoint(group.id, point.id, "point", v)
                                    }
                                    placeholder="Position"
                                  />
                                </td>
                                <td className="border border-slate-800 p-2">
                                  <InlineField
                                    value={point.add || ""}
                                    onChange={(v) =>
                                      updateUTPoint(group.id, point.id, "add", v)
                                    }
                                    placeholder="Max"
                                  />
                                </td>
                                <td className="border border-slate-800 p-2">
                                  <InlineField
                                    value={point.min || ""}
                                    onChange={(v) =>
                                      updateUTPoint(group.id, point.id, "min", v)
                                    }
                                    placeholder="Min"
                                  />
                                </td>
                                <td className="border border-slate-800 p-2">
                                  <InlineField
                                    value={point.nominal || ""}
                                    onChange={(v) =>
                                      updateUTPoint(group.id, point.id, "nominal", v)
                                    }
                                    placeholder="Nominal"
                                  />
                                </td>
                                <td className="border border-slate-800 p-2">
                                  <InlineField
                                    value={point.observation || ""}
                                    onChange={(v) =>
                                      updateUTPoint(
                                        group.id,
                                        point.id,
                                        "observation",
                                        v,
                                      )
                                    }
                                    placeholder="Observation"
                                  />
                                </td>
                                <td className="border border-slate-800 p-2 text-center">
                                  {(group.points || []).length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removeUTPoint(group.id, point.id)}
                                      className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="hidden space-y-4" id="toc-schematics">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  5.0 Schematics of Anomaly
                </h2>
                <div className="grid grid-cols-1 gap-6">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      Schematic of Anomaly
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 border border-slate-800 text-xs font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                        <Camera size={14} /> Upload Photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            handleGeneralImageUpload(
                              "diagramImage",
                              file,
                              "schematic anomaly photo",
                            );
                          }}
                        />
                      </label>
                      {reportData.general.diagramImage ? (
                        <>
                          <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                            Photo attached
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleChange("general", "diagramImage", "")
                            }
                            className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-500 uppercase tracking-widest">
                          No photo uploaded
                        </span>
                      )}
                    </div>
                  </div>
                  {reportData.general.diagramImage ? (
                    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                        Schematic Preview
                      </p>
                      <img
                        src={reportData.general.diagramImage}
                        alt="Schematic preview"
                        className="mt-3 max-h-80 w-full rounded-xl border border-slate-800 object-contain bg-white p-3"
                      />
                      <div className="mt-4">
                        <TextArea
                          label="Photo Note"
                          value={reportData.general.diagramImageNote || ""}
                          onChange={(v) =>
                            handleChange("general", "diagramImageNote", v)
                          }
                          placeholder="Add note for uploaded schematic anomaly image"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>

              <section className="space-y-4" id="toc-pid-anomaly">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  6.0 P&amp; ID of Anomaly
                </h2>
                <div className="grid grid-cols-1 gap-6">
                  <InputField
                    label="P& ID Heading"
                    value={reportData.inspection.pidTitle || ""}
                    onChange={(v) => handleChange("inspection", "pidTitle", v)}
                    placeholder="P& ID of Anomaly"
                  />
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      P&amp; ID Anomaly Photo
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 border border-slate-800 text-xs font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                        <Camera size={14} /> Upload Photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            handleGeneralImageUpload(
                              "pidImage",
                              file,
                              "p&id anomaly photo",
                            );
                          }}
                        />
                      </label>
                      {reportData.general.pidImage ? (
                        <>
                          <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                            Photo attached
                          </span>
                          <button
                            type="button"
                            onClick={() => handleChange("general", "pidImage", "")}
                            className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-500 uppercase tracking-widest">
                          No photo uploaded
                        </span>
                      )}
                    </div>
                    {reportData.general.pidImage ? (
                      <>
                        <img
                          src={reportData.general.pidImage}
                          alt="P&ID preview"
                          className="max-h-96 w-full rounded-xl border border-slate-800 object-contain bg-white p-3"
                        />
                        <TextArea
                          label="Photo Note"
                          value={reportData.general.pidImageNote || ""}
                          onChange={(v) =>
                            handleChange("general", "pidImageNote", v)
                          }
                          placeholder="Add note for uploaded P&ID anomaly image"
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="space-y-4" id="toc-iso-drawings">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  ISO Drawings
                </h2>
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                      ISO Drawing
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-800 bg-slate-900 px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-300 transition-colors hover:border-orange-500 hover:text-white">
                        <Camera size={14} /> Upload Drawing
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            handleGeneralImageUpload("isoImage", file, "iso drawing");
                            event.target.value = "";
                          }}
                        />
                      </label>
                      {reportData.general.isoImage ? (
                        <>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Drawing attached</span>
                          <button
                            type="button"
                            onClick={() => handleChange("general", "isoImage", "")}
                            className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] uppercase tracking-widest text-slate-500">No drawing uploaded</span>
                      )}
                    </div>
                    {reportData.general.isoImage ? (
                      <>
                        <img
                          src={reportData.general.isoImage}
                          alt="ISO drawing preview"
                          className="max-h-96 w-full rounded-xl border border-slate-800 bg-white p-3 object-contain"
                        />
                        <TextArea
                          label="Drawing Note"
                          value={reportData.general.isoImageNote || ""}
                          onChange={(value) => handleChange("general", "isoImageNote", value)}
                          placeholder="Add a note for the ISO drawing"
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="space-y-4" id="toc-equipment-calibration-certificate">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  Equipment Calibration Certificate
                </h2>
                <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    Equipment Calibration Certificate
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-800 bg-slate-900 px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-300 transition-colors hover:border-orange-500 hover:text-white">
                      <Camera size={14} /> Upload Certificate
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          handleGeneralImageUpload(
                            "equipmentCalibrationCertificate",
                            file,
                            "equipment calibration certificate",
                          );
                          event.target.value = "";
                        }}
                      />
                    </label>
                    {reportData.general.equipmentCalibrationCertificate ? (
                      <>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Certificate attached</span>
                        <button
                          type="button"
                          onClick={() => handleChange("general", "equipmentCalibrationCertificate", "")}
                          className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className="text-[10px] uppercase tracking-widest text-slate-500">No certificate uploaded</span>
                    )}
                  </div>
                  {reportData.general.equipmentCalibrationCertificate ? (
                    <>
                      <img
                        src={reportData.general.equipmentCalibrationCertificate}
                        alt="Equipment calibration certificate preview"
                        className="max-h-96 w-full rounded-xl border border-slate-800 bg-white p-3 object-contain"
                      />
                      <TextArea
                        label="Certificate Note"
                        value={reportData.general.equipmentCalibrationCertificateNote || ""}
                        onChange={(value) => handleChange("general", "equipmentCalibrationCertificateNote", value)}
                        placeholder="Add a note for the equipment calibration certificate"
                      />
                    </>
                  ) : null}
                </div>
              </section>

              <section className="space-y-4" id="toc-inspector-certificate">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  Inspector Certificate
                </h2>
                <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    Inspector Certificate
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-800 bg-slate-900 px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-300 transition-colors hover:border-orange-500 hover:text-white">
                      <Camera size={14} /> Upload Certificate
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          handleGeneralImageUpload("inspectorCertificate", file, "inspector certificate");
                          event.target.value = "";
                        }}
                      />
                    </label>
                    {reportData.general.inspectorCertificate ? (
                      <>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Certificate attached</span>
                        <button type="button" onClick={() => handleChange("general", "inspectorCertificate", "")} className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300">
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className="text-[10px] uppercase tracking-widest text-slate-500">No certificate uploaded</span>
                    )}
                  </div>
                  {reportData.general.inspectorCertificate ? (
                    <>
                      <img src={reportData.general.inspectorCertificate} alt="Inspector certificate preview" className="max-h-96 w-full rounded-xl border border-slate-800 bg-white p-3 object-contain" />
                      <TextArea label="Certificate Note" value={reportData.general.inspectorCertificateNote || ""} onChange={(value) => handleChange("general", "inspectorCertificateNote", value)} placeholder="Add a note for the inspector certificate" />
                    </>
                  ) : null}
                </div>
              </section>

              <section className="space-y-4" id="toc-anomaly-guide-summary">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Anomaly Guide Summary</h2>
                  <button type="button" onClick={addAnomalyGuideRow} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add More</button>
                </div>
                <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] table-fixed border-collapse text-xs text-slate-100">
                      <thead className="bg-slate-700 text-white">
                        <tr>
                          <th className="w-[12%] border border-slate-500 p-2">Damage Class</th>
                          <th className="w-[37%] border border-slate-500 p-2">Classification</th>
                          <th className="w-[24%] border border-slate-500 p-2">General Description</th>
                          <th className="w-[21%] border border-slate-500 p-2">Action to Take</th>
                          <th className="w-[6%] border border-slate-500 p-2">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(reportData.general?.anomalyGuide?.rows || PEC_ANOMALY_GUIDE_DEFAULTS.rows).map((row, index) => (
                          <tr key={`anomaly-guide-${index}`}>
                            <td className="border border-slate-700 p-2">
                              <input value={row.damageClass || ""} onChange={(event) => updateAnomalyGuide("damageClass", event.target.value, index)} aria-label={`Damage class ${index + 1}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" />
                            </td>
                            <td className="border border-slate-700 p-2">
                              <TextArea label={`Class ${index} classification`} value={row.classification || ""} onChange={(value) => updateAnomalyGuide("classification", value, index)} />
                            </td>
                            <td className="border border-slate-700 p-2">
                              <TextArea label={`Class ${index} description`} value={row.generalDescription || ""} onChange={(value) => updateAnomalyGuide("generalDescription", value, index)} />
                            </td>
                            <td className="border border-slate-700 p-2">
                              <TextArea label={`Class ${index} action`} value={row.action || ""} onChange={(value) => updateAnomalyGuide("action", value, index)} />
                            </td>
                            <td className="border border-slate-700 p-2 text-center">
                              {index > 0 ? <button type="button" onClick={() => removeAnomalyGuideRow(index)} aria-label={`Remove damage class ${index + 1}`} className="text-[10px] font-bold uppercase text-red-400 hover:text-red-300">Remove</button> : <span className="text-slate-500">—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <TextArea label="Anomaly Guide Note" value={reportData.general?.anomalyGuide?.note || ""} onChange={(value) => updateAnomalyGuide("note", value)} />
                </div>
              </section>

              <section className="space-y-4" id="toc-wall-thickness-summary">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Summary</h2>
                  <button type="button" onClick={addWallThicknessSummaryRow} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add More</button>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <table className="w-full min-w-[1000px] table-fixed border-collapse text-xs text-slate-100">
                    <thead className="bg-slate-700 text-white">
                      <tr>
                        <th className="w-[14%] border border-slate-500 p-2">Anomaly Number</th>
                        <th className="w-[14%] border border-slate-500 p-2">Component</th>
                        <th className="w-[9%] border border-slate-500 p-2">Size</th>
                        <th className="w-[13%] border border-slate-500 p-2">Min measured thickness (mm)</th>
                        <th className="w-[14%] border border-slate-500 p-2">Acceptable wall thickness (mm)</th>
                        <th className="w-[13%] border border-slate-500 p-2">Nominal wall thickness (mm)</th>
                        <th className="w-[17%] border border-slate-500 p-2">Remarks</th>
                        <th className="w-[6%] border border-slate-500 p-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(reportData.general?.wallThicknessSummary || PEC_WALL_THICKNESS_SUMMARY_DEFAULTS).map((row, index) => (
                        <tr key={`wall-thickness-summary-${index}`}>
                          {[
                            ["anomalyNumber", "Anomaly number"],
                            ["component", "Component"],
                            ["size", "Size"],
                            ["minMeasuredThickness", "Minimum measured thickness"],
                            ["acceptableWallThickness", "Acceptable wall thickness"],
                            ["nominalWallThickness", "Nominal wall thickness"],
                            ["remarks", "Remarks"],
                          ].map(([field, label]) => (
                            <td key={field} className="border border-slate-700 p-1">
                              <input value={row[field] || ""} onChange={(event) => updateWallThicknessSummary(index, field, event.target.value)} aria-label={`${label}, row ${index + 1}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" />
                            </td>
                          ))}
                          <td className="border border-slate-700 p-1 text-center">
                            {index > 0 ? <button type="button" onClick={() => removeWallThicknessSummaryRow(index)} aria-label={`Remove summary row ${index + 1}`} className="text-[10px] font-bold uppercase text-red-400 hover:text-red-300">Remove</button> : <span className="text-slate-500">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-4" id="toc-scan-summary">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Scan Summary</h2>
                <div className="space-y-6 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between"><h3 className="text-[10px] font-bold uppercase tracking-widest text-orange-400">Measurement Details</h3><button type="button" onClick={() => addScanSummaryRow("measurementDetails")} className="rounded-sm border border-orange-500 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-orange-300">Add More</button></div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[900px] table-fixed border-collapse text-xs text-slate-100">
                        <thead className="bg-slate-700 text-white">
                          <tr>
                            <th className="w-[7%] border border-slate-500 p-2">SN</th>
                            <th className="w-[14%] border border-slate-500 p-2">Zone No.</th>
                            <th className="w-[27%] border border-slate-500 p-2">Component</th>
                            <th className="w-[14%] border border-slate-500 p-2">Component Size (dia)</th>
                            <th className="w-[18%] border border-slate-500 p-2">Number of Scan Measurements</th>
                            <th className="w-[12%] border border-slate-500 p-2">Anomaly No.</th>
                            <th className="w-[8%] border border-slate-500 p-2">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(reportData.general?.scanSummary?.measurementDetails || PEC_SCAN_MEASUREMENT_DEFAULTS).map((row, index) => (
                            <tr key={`scan-measurement-${index}`}>
                              <td className="border border-slate-700 p-2 text-center">{index + 1}</td>
                              {[["zoneNo", "Zone number"], ["component", "Component"], ["componentSize", "Component size"], ["scanMeasurements", "Number of scan measurements"], ["anomalyNo", "Anomaly number"]].map(([field, label]) => (
                                <td key={field} className="border border-slate-700 p-1"><input value={row[field] || ""} onChange={(event) => updateScanSummaryRow("measurementDetails", index, field, event.target.value)} aria-label={`${label}, row ${index + 1}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" /></td>
                              ))}
                              <td className="border border-slate-700 p-1 text-center">{index > 0 ? <button type="button" onClick={() => removeScanSummaryRow("measurementDetails", index)} className="text-[10px] font-bold uppercase text-red-400">Remove</button> : <span className="text-slate-500">-</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between"><h3 className="text-[10px] font-bold uppercase tracking-widest text-orange-400">Scan Details</h3><button type="button" onClick={() => addScanSummaryRow("scanDetails")} className="rounded-sm border border-orange-500 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-orange-300">Add More</button></div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[1500px] table-fixed border-collapse text-[10px] text-slate-100">
                        <thead className="bg-slate-700 text-white">
                          <tr>
                            <th rowSpan={2} className="border border-slate-500 p-2">Zone Number</th>
                            <th colSpan={2} className="border border-slate-500 p-2">Scan Area</th>
                            <th colSpan={2} className="border border-slate-500 p-2">Min. Wall Thickness Location</th>
                            {["Nominal THK", "Corrosion Allowance (mm)", "Min. Wall THK (mm)", "Max. Wall THK (mm)", "Avg. THK (mm)", "Diminution", "% Diminution", "Result"].map((label) => <th key={label} rowSpan={2} className="border border-slate-500 p-2">{label}</th>)}
                            <th rowSpan={2} className="border border-slate-500 p-2">Action</th>
                          </tr>
                          <tr>
                            {["Axial Size (mm)", "Circ. Size (mm)", "Axial Location (mm)", "Circ. Location (mm)"].map((label) => <th key={label} className="border border-slate-500 p-2">{label}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {(reportData.general?.scanSummary?.scanDetails || PEC_SCAN_DETAIL_DEFAULTS).map((row, index) => (
                            <tr key={`scan-detail-${index}`}>
                              {[["zoneNumber", "Zone number"], ["axialSize", "Axial size"], ["circumferentialSize", "Circumferential size"], ["axialLocation", "Axial location"], ["circumferentialLocation", "Circumferential location"], ["nominalThickness", "Nominal thickness"], ["corrosionAllowance", "Corrosion allowance"], ["minWallThickness", "Minimum wall thickness"], ["maxWallThickness", "Maximum wall thickness"], ["averageThickness", "Average thickness"], ["diminution", "Diminution"], ["percentDiminution", "Percent diminution"]].map(([field, label]) => (
                                <td key={field} className={`border border-slate-700 p-1 ${["minWallThickness", "maxWallThickness", "averageThickness"].includes(field) ? "bg-emerald-900/40" : ""}`}><input value={row[field] || ""} onChange={(event) => updateScanSummaryRow("scanDetails", index, field, event.target.value)} aria-label={`${label}, row ${index + 1}`} className="w-full min-w-16 rounded border border-slate-700 bg-slate-950 px-1 py-2 text-slate-100 outline-none focus:border-orange-500" /></td>
                              ))}
                              <td className="border border-slate-700 p-1"><select value={row.result || "Reject"} onChange={(event) => updateScanSummaryRow("scanDetails", index, "result", event.target.value)} aria-label={`Result, row ${index + 1}`} className="w-full rounded border border-slate-700 bg-slate-950 px-1 py-2 text-slate-100"><option>Reject</option><option>Accept</option></select></td>
                              <td className="border border-slate-700 p-1 text-center">{index > 0 ? <button type="button" onClick={() => removeScanSummaryRow("scanDetails", index)} className="text-[10px] font-bold uppercase text-red-400">Remove</button> : <span className="text-slate-500">-</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </section>

              <section className="space-y-4" id="toc-piping-checklist">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Piping Checklist</h2>
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <table className="w-full min-w-[1000px] table-fixed border-collapse text-xs text-slate-100">
                    <thead className="bg-slate-700 text-white">
                      <tr>
                        <th className="w-[7%] border border-slate-500 p-2">SN</th>
                        <th className="w-[47%] border border-slate-500 p-2 text-left">Inspection Item</th>
                        <th className="w-[8%] border border-slate-500 p-2">OK</th>
                        <th className="w-[12%] border border-slate-500 p-2">Anomaly</th>
                        <th className="w-[8%] border border-slate-500 p-2">NA</th>
                        <th className="w-[18%] border border-slate-500 p-2">Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(reportData.general?.pipingChecklist || PEC_PIPING_CHECKLIST_DEFAULTS).map((row, index, rows) => (
                        <React.Fragment key={row.id || `piping-form-${index}`}>
                          {index === 0 || rows[index - 1]?.section !== row.section ? (
                            <tr><th colSpan={6} className="border border-slate-500 bg-slate-600 p-2 text-left uppercase">{row.section}</th></tr>
                          ) : null}
                          <tr>
                            <td className="border border-slate-700 p-2 text-center">{index + 1}</td>
                            <td className="border border-slate-700 p-1"><input value={row.description || ""} onChange={(event) => updatePipingChecklistRow(index, "description", event.target.value)} aria-label={`Piping checklist item ${index + 1}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" /></td>
                            {["OK", "ANOMALY", "NA"].map((status) => <td key={status} className="border border-slate-700 p-2 text-center"><input type="radio" name={`piping-status-${row.id || index}`} checked={row.status === status} onChange={() => updatePipingChecklistRow(index, "status", status)} aria-label={`${status} for checklist item ${index + 1}`} /></td>)}
                            <td className="border border-slate-700 p-1"><input value={row.remarks || ""} onChange={(event) => updatePipingChecklistRow(index, "remarks", event.target.value)} aria-label={`Remarks for checklist item ${index + 1}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" /></td>
                          </tr>
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-4" id="toc-anomaly-report">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Anomaly Report</h2>
                  <button type="button" onClick={addAnomalyReportRow} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add Anomaly</button>
                </div>
                <div className="space-y-5">
                  {(reportData.general?.anomalyReport || PEC_ANOMALY_REPORT_DEFAULTS).map((row, index) => (
                    <div key={row.id} className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">Anomaly {row.anomalyNumber || index + 1}</h3>
                        {(reportData.general?.anomalyReport || PEC_ANOMALY_REPORT_DEFAULTS).length > 1 ? <button type="button" onClick={() => removeAnomalyReportRow(row.id)} className="text-[10px] font-bold uppercase tracking-widest text-red-400">Remove</button> : null}
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        {[["anomalyNumber", "Anomaly Number"], ["damageClass", "Damage Class"], ["component", "Component"]].map(([field, label]) => <InputField key={field} label={label} value={row[field] || ""} onChange={(value) => updateAnomalyReportRow(index, field, value)} />)}
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <TextArea label="Comment" value={row.comment || ""} onChange={(value) => updateAnomalyReportRow(index, "comment", value)} />
                        <TextArea label="Recommendation" value={row.recommendation || ""} onChange={(value) => updateAnomalyReportRow(index, "recommendation", value)} />
                      </div>
                      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        {[["generalViewImage", "General View"], ["closeViewImage", "Close View"]].map(([field, label]) => (
                          <div key={field} className="space-y-3 rounded-lg border border-slate-800 p-3">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label} of Anomaly {row.anomalyNumber}</p>
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                              <Camera size={14} /> Upload Image
                              <input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleAnomalyReportImageUpload(row.id, field, file); event.target.value = ""; }} />
                            </label>
                            {row[field] ? <div className="space-y-2"><img src={row[field]} alt={`${label} of anomaly ${row.anomalyNumber}`} className="max-h-64 w-full rounded border border-slate-700 bg-white object-contain" /><button type="button" onClick={() => updateAnomalyReportRow(index, field, "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button></div> : <p className="text-xs text-slate-500">No image uploaded</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4" id="toc-scan-plan">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Scan Plan</h2>
                  <button type="button" onClick={addScanPlan} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add More Scan Plan</button>
                </div>
                <div className="space-y-5">
                  {(reportData.general?.scanPlans || PEC_SCAN_PLAN_DEFAULTS).map((plan, index) => (
                    <div key={plan.id} className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 xl:grid-cols-2">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between"><h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">Scan Plan {index + 1}</h3>{(reportData.general?.scanPlans || PEC_SCAN_PLAN_DEFAULTS).length > 1 ? <button type="button" onClick={() => removeScanPlan(plan.id)} className="text-[10px] font-bold uppercase tracking-widest text-red-400">Remove</button> : null}</div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {[["name", "Name"], ["geometry", "Geometry"], ["material", "Material"], ["dimensions", "Dimensions"], ["nominalWallThickness", "Nominal Wall Thickness"], ["coatingInsulation", "Coating / Insulation"], ["jacketMaterial", "Jacket Material"], ["jacketThickness", "Jacket Thickness"], ["wiremeshReinforcementBar", "Wiremesh / Reinforcement Bar"]].map(([field, label]) => <InputField key={field} label={label} value={plan[field] || ""} onChange={(value) => updateScanPlan(plan.id, field, value)} />)}
                        </div>
                      </div>
                      <div className="space-y-3 rounded-lg border border-slate-800 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Scan Plan Photo</p>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500"><Camera size={14} /> Upload Photo<input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleScanPlanPhotoUpload(plan.id, file); event.target.value = ""; }} /></label>
                        {plan.photo ? <div className="space-y-2"><img src={plan.photo} alt={`Scan plan ${index + 1}`} className="max-h-96 w-full rounded border border-slate-700 bg-white object-contain" /><button type="button" onClick={() => updateScanPlan(plan.id, "photo", "")} className="text-[10px] font-bold uppercase text-red-400">Remove photo</button></div> : <p className="text-xs text-slate-500">No scan plan photo uploaded</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4" id="toc-scan-data">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Scan Data</h2>
                <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
                    {[["probe", "Probe"], ["probeFootprint", "Probe Footprint"], ["circumferentialFootprint", "Circumferential Footprint"], ["pulseDuration", "Pulse Duration"], ["maxPower", "Max. Power"], ["aScanStartTime", "A-scan Start Time"], ["aScanDuration", "A-scan Duration"], ["characteristicDecayTime", "Characteristic Decay Time"], ["jacketDelay", "Jacket Delay"], ["pecAutosetMainChannel", "PEC Autoset Main Channel"], ["acquisitionRate", "Acquisition Rate"], ["lineFilterFrequency", "Line Filter Frequency"], ["sizingAlgorithm", "Sizing Algorithm"], ["resolution", "Resolution"]].map(([field, label]) => <InputField key={field} label={label} value={reportData.general.scanData?.[field] ?? PEC_SCAN_DATA_DEFAULTS[field]} onChange={(value) => updateScanDataField(field, value)} />)}
                  </div>
                  <div className="space-y-3 rounded-lg border border-slate-800 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Scan Data Image</p>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500"><Camera size={14} /> Upload Scan Data Image<input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleGeneralImageUpload("scanDataPhoto", file, "scan data image"); event.target.value = ""; }} /></label>
                    {reportData.general.scanDataPhoto ? <div className="space-y-2"><img src={reportData.general.scanDataPhoto} alt="PEC scan data" className="max-h-72 w-full rounded border border-slate-700 bg-white object-contain" /><button type="button" onClick={() => handleChange("general", "scanDataPhoto", "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button></div> : <p className="text-xs text-slate-500">No scan data image uploaded</p>}
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between"><h3 className="text-[10px] font-bold uppercase tracking-widest text-orange-400">Wall Thickness Values (mm)</h3><button type="button" onClick={addScanDataMeasurement} className="rounded-sm border border-orange-500 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-orange-300">Add Row</button></div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[1400px] table-fixed border-collapse text-[10px] text-slate-100">
                        <thead className="bg-slate-700 text-white"><tr>{[["zone", "Scan Zone"], ["scanAreaLength", "Scan Area Length"], ["scanAreaCircumference", "Scan Area H/Circ"], ["nominalThickness", "Nominal Thickness"], ["corrosionAllowance", "C.A"], ["minThickness", "Min THK"], ["averageMinThickness", "Avg. THK"], ["circumferentialLocation", "Circ. Location THK"], ["axialLocation", "Axial Location THK"], ["maxThickness", "Max. Thickness"], ["averageThickness", "Average Thickness"]].map(([, label]) => <th key={label} className="border border-slate-500 p-2">{label}</th>)}<th className="border border-slate-500 p-2">Action</th></tr></thead>
                        <tbody>{(reportData.general.scanData?.measurements || PEC_SCAN_DATA_DEFAULTS.measurements).map((row, index) => <tr key={row.id}><td className="border border-slate-700 p-1"><input value={row.zone || ""} onChange={(event) => updateScanDataMeasurement(index, "zone", event.target.value)} aria-label={`Scan zone row ${index + 1}`} className="w-full bg-slate-950 p-2" /></td>{[["scanAreaLength", "Scan area length"], ["scanAreaCircumference", "Scan area circumference"], ["nominalThickness", "Nominal thickness"], ["corrosionAllowance", "Corrosion allowance"], ["minThickness", "Minimum thickness"], ["averageMinThickness", "Average thickness"], ["circumferentialLocation", "Circumferential location"], ["axialLocation", "Axial location"], ["maxThickness", "Maximum thickness"], ["averageThickness", "Average thickness"]].map(([field, label]) => <td key={field} className="border border-slate-700 p-1"><input value={row[field] || ""} onChange={(event) => updateScanDataMeasurement(index, field, event.target.value)} aria-label={`${label}, row ${index + 1}`} className="w-full bg-slate-950 p-2" /></td>)}<td className="border border-slate-700 p-1 text-center"><button type="button" onClick={() => removeScanDataMeasurement(row.id)} className="text-red-400">Remove</button></td></tr>)}</tbody>
                      </table>
                    </div>
                  </div>
                  <InputField label="Result" value={reportData.general.scanData?.result || ""} onChange={(value) => updateScanDataField("result", value)} />
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3"><TextArea label="Limitation" value={reportData.general.scanData?.limitation || ""} onChange={(value) => updateScanDataField("limitation", value)} /><TextArea label="Sizing" value={reportData.general.scanData?.sizing || ""} onChange={(value) => updateScanDataField("sizing", value)} /><TextArea label="Indication" value={reportData.general.scanData?.indication || ""} onChange={(value) => updateScanDataField("indication", value)} /></div>
                </div>
              </section>

              <section className="hidden space-y-4" id="toc-inspected-equipment">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  7.0 Schematic of Inspected Equipment/Piping/Structure
                </h2>
                <div className="grid grid-cols-1 gap-6">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      Inspected Equipment/Piping/Structure Schematic
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 border border-slate-800 text-xs font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                        <Camera size={14} /> Upload Photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            handleGeneralImageUpload(
                              "inspectedEquipmentImage",
                              file,
                              "inspected equipment schematic",
                            );
                          }}
                        />
                      </label>
                      {reportData.general.inspectedEquipmentImage ? (
                        <>
                          <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                            Photo attached
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleChange("general", "inspectedEquipmentImage", "")
                            }
                            className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-500 uppercase tracking-widest">
                          No photo uploaded
                        </span>
                      )}
                    </div>
                    {reportData.general.inspectedEquipmentImage ? (
                      <>
                        <img
                          src={reportData.general.inspectedEquipmentImage}
                          alt="Inspected equipment schematic preview"
                          className="max-h-96 w-full rounded-xl border border-slate-800 object-contain bg-white p-3"
                        />
                        <TextArea
                          label="Photo Note"
                          value={reportData.general.inspectedEquipmentImageNote || ""}
                          onChange={(v) =>
                            handleChange(
                              "general",
                              "inspectedEquipmentImageNote",
                              v,
                            )
                          }
                          placeholder="Add note for uploaded inspected equipment image"
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="space-y-4" id="toc-photographic-details">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                      Photographic Details
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Add photos and captions. These entries populate the report photo pages.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addGeneralPhoto}
                    className="rounded-sm border border-orange-500 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-orange-300 hover:bg-orange-500/10"
                  >
                    Add More Photos
                  </button>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {normalizeGeneralPhotos(reportData.general?.generalPhotos).map((photo, index) => (
                    <div key={photo.id} className="space-y-3 rounded-sm border border-slate-700 bg-slate-950/60 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                          Photo {String(index + 1).padStart(2, "0")}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeGeneralPhoto(photo.id)}
                          className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                        >
                          Remove
                        </button>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                        <Camera size={14} /> Upload Photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) handleGeneralPhotoUpload(photo.id, file);
                            event.target.value = "";
                          }}
                        />
                      </label>
                      {photo.photo ? (
                        <img
                          src={photo.photo}
                          alt={`PEC report photo ${index + 1}`}
                          className="h-44 w-full rounded-sm border border-slate-700 bg-white object-contain"
                        />
                      ) : (
                        <div className="flex h-44 items-center justify-center border border-dashed border-slate-700 text-xs italic text-slate-500">
                          No photo uploaded
                        </div>
                      )}
                      <TextArea
                        label="Caption / Description"
                        value={photo.caption}
                        onChange={(value) => updateGeneralPhoto(photo.id, "caption", value)}
                        placeholder="Describe the photo"
                      />
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4" id="toc-signature">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-500 mt-12 bg-slate-900">
                  Signature
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {canViewInspectorField && (
                    <div className="space-y-4">
                      <InputField
                        label="Inspector"
                        value={
                          reportData.signoff.inspector ||
                          reportData.general.inspectorName ||
                          location.state?.preFill?.inspectorName ||
                          ""
                        }
                        onChange={(v) => handleChange("signoff", "inspector", v)}
                        required
                      />
                      <InputField
                        label="Inspector Qualification"
                        value={reportData.signoff.inspectorQualification || ""}
                        onChange={(v) =>
                          handleChange("signoff", "inspectorQualification", v)
                        }
                        placeholder="e.g. ASNT Level II"
                      />
                    </div>
                  )}
                  {canViewLeadField && (
                    <div className="space-y-4">
                      <InputField
                        label="Lead Inspector"
                        value={
                          reportData.signoff.reviewer ||
                          reportData.general.supervisorName ||
                          location.state?.preFill?.supervisorName ||
                          ""
                        }
                        onChange={(v) => handleChange("signoff", "reviewer", v)}
                        required
                      />
                      <InputField
                        label="Lead Inspector Qualification"
                        value={reportData.signoff.reviewerQualification || ""}
                        onChange={(v) =>
                          handleChange("signoff", "reviewerQualification", v)
                        }
                        placeholder="e.g. ASNT Level III"
                      />
                    </div>
                  )}
                  {canViewManagerField && (
                    <div className="space-y-4">
                      <InputField
                        label="NDT Manager"
                        value={
                          reportData.signoff.manager ||
                          reportData.general.managerName ||
                          location.state?.preFill?.managerName ||
                          ""
                        }
                        onChange={(v) => handleChange("signoff", "manager", v)}
                        required
                      />
                      <InputField
                        label="NDT Manager Qualification"
                        value={reportData.signoff.managerQualification || ""}
                        onChange={(v) =>
                          handleChange("signoff", "managerQualification", v)
                        }
                        placeholder="e.g. NDT Level III"
                      />
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {canViewInspectorSignature && (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        Inspector Signature
                      </label>
                      <div className="flex items-center gap-3">
                        {canEditInspectorSignature && (
                          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 border border-slate-800 text-xs font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                            <Camera size={14} /> Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                handleSignoffUpload(
                                  "inspectorSignature",
                                  file,
                                  "inspector signature",
                                );
                              }}
                            />
                          </label>
                        )}
                        {reportData.signoff.inspectorSignature && (
                          <>
                            <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                              Signature attached
                            </span>
                            {canEditInspectorSignature && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleChange(
                                    "signoff",
                                    "inspectorSignature",
                                    "",
                                  )
                                }
                                className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                              >
                                Remove
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                  {canViewLeadSignature && (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        Lead Inspector Signature
                      </label>
                      <div className="flex items-center gap-3">
                        {canEditLeadSignature && (
                          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 border border-slate-800 text-xs font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                            <Camera size={14} /> Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                handleSignoffUpload(
                                  "reviewerSignature",
                                  file,
                                  "reviewer signature",
                                );
                              }}
                            />
                          </label>
                        )}
                        {reportData.signoff.reviewerSignature && (
                          <>
                            <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                              Signature attached
                            </span>
                            {canEditLeadSignature && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleChange(
                                    "signoff",
                                    "reviewerSignature",
                                    "",
                                  )
                                }
                                className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                              >
                                Remove
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                  {canViewManagerSignature && (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        NDT Manager Signature
                      </label>
                      <div className="flex items-center gap-3">
                        {canEditManagerSignature && (
                          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 border border-slate-800 text-xs font-bold uppercase tracking-widest text-slate-300 hover:text-white hover:border-orange-500 transition-colors cursor-pointer">
                            <Camera size={14} /> Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                handleSignoffUpload(
                                  "managerSignature",
                                  file,
                                  "manager signature",
                                );
                              }}
                            />
                          </label>
                        )}
                        {reportData.signoff.managerSignature && (
                          <>
                            <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                              Signature attached
                            </span>
                            {canEditManagerSignature && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleChange(
                                    "signoff",
                                    "managerSignature",
                                    "",
                                  )
                                }
                                className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                              >
                                Remove
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>

            </div>
            {user?.role === "Inspector" && !hideSaveReportButton && (
              <div className="mt-8 flex justify-start">
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="bg-orange-600 px-6 py-3 rounded-sm text-xs font-bold uppercase tracking-widest flex items-center gap-2 hover:bg-orange-700 shadow-lg disabled:opacity-50"
                >
                  <Save size={14} /> {isSaving ? "Saving..." : "Save Report"}
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

const InputField = ({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder = "",
}) => (
  <div className="flex flex-col gap-2">
    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
      {label}
    </label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      placeholder={placeholder}
      className="bg-slate-950 border border-slate-800 p-3 rounded-sm text-sm text-white focus:border-orange-500 outline-none transition-all"
    />
  </div>
);

const InlineField = ({ value, onChange, placeholder, type = "text" }) => (
  <input
    type={type}
    value={value}
    placeholder={placeholder}
    aria-label={placeholder}
    onChange={(e) => onChange(e.target.value)}
    className="bg-slate-950 border border-slate-800 p-3 rounded-sm text-xs text-white focus:border-orange-500 outline-none transition-all"
  />
);

const TextArea = ({ label, value, onChange, required = false }) => (
  <div className="flex flex-col gap-2">
    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
      {label}
    </label>
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={4}
      required={required}
      className="bg-slate-950 border border-slate-800 p-3 rounded-sm text-sm text-white focus:border-orange-500 outline-none transition-all resize-none"
    />
  </div>
);

const InfoLabel = ({ children, className = "" }) => (
  <td className={`border border-black bg-sky-100 px-1 py-1 text-center uppercase ${className}`}>
    {children}
  </td>
);

const InfoValue = ({ children }) => (
  <td className="border border-black px-1 py-1 text-center">{children}</td>
);

export const PecWebView = ({
  reportData,
  companyLogo = "",
  onBack,
  hideControls = false,
}) => {
  const reportRootRef = useRef(null);
  const generalInformation = {
    equipmentDetails: {
      ...PEC_GENERAL_INFORMATION_DEFAULTS.equipmentDetails,
      ...(reportData?.general?.equipmentDetails || {}),
    },
    systemSettings: {
      ...PEC_GENERAL_INFORMATION_DEFAULTS.systemSettings,
      ...(reportData?.general?.systemSettings || {}),
    },
    componentDetails: {
      ...PEC_GENERAL_INFORMATION_DEFAULTS.componentDetails,
      ...(reportData?.general?.componentDetails || {}),
    },
    inspectionResult: {
      ...PEC_GENERAL_INFORMATION_DEFAULTS.inspectionResult,
      ...(reportData?.general?.inspectionResult || {}),
    },
    note: reportData?.general?.note || PEC_GENERAL_INFORMATION_DEFAULTS.note,
  };
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isPdfExportMode, setIsPdfExportMode] = useState(false);
  const [fallbackLocationLogo, setFallbackLocationLogo] = useState("");
  const resolvedCompanyLogo =
    companyLogo ||
    reportData?.general?.companyLogo ||
    reportData?.general?.companyLogoUrl ||
    "";
  const directLocationLogo =
    reportData?.general?.locationLogo || reportData?.locationLogo || "";
  const resolvedLocationLogo = directLocationLogo || fallbackLocationLogo;

  useEffect(() => {
    if (directLocationLogo) {
      setFallbackLocationLogo("");
      return;
    }
    let active = true;
    const loadLocationLogo = async () => {
      const logoUrl = await fetchLocationLogoFromDirectory({
        locationId: reportData?.general?.locationId || "",
        locationName: reportData?.general?.platform || "",
        clientId: reportData?.general?.clientId || "",
        clientName: reportData?.general?.client || "",
      });
      if (active && logoUrl) {
        setFallbackLocationLogo(logoUrl);
      }
    };
    loadLocationLogo();
    return () => {
      active = false;
    };
  }, [
    directLocationLogo,
    reportData?.general?.locationId,
    reportData?.general?.platform,
    reportData?.general?.clientId,
    reportData?.general?.client,
  ]);
  const handleDownloadPdf = async () => {
    if (!reportRootRef.current) {
      toast.error("Report content is not ready for PDF export.");
      return;
    }
    if (!auth.currentUser) {
      toast.error("Sign in before exporting this report.");
      return;
    }

    setIsDownloadingPdf(true);
    try {
      setIsPdfExportMode(true);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await document.fonts?.ready;

      const reportImages = Array.from(
        reportRootRef.current.querySelectorAll("img")
      );
      await Promise.all(
        reportImages.map(async (image) => {
          if (image.complete) {
            if (typeof image.decode === "function") {
              await image.decode().catch(() => { });
            }
            return;
          }
          await new Promise((resolve) => {
            image.addEventListener("load", resolve, { once: true });
            image.addEventListener("error", resolve, { once: true });
            window.setTimeout(resolve, 5000);
          });
        })
      );

      const fileBase =
        reportData?.general?.projectId ||
        reportData?.general?.reportNum ||
        reportData?.general?.projectName ||
        "inspection-report";
      const safeFileBase = String(fileBase)
        .trim()
        .replace(/[^\w-]+/g, "_")
        .replace(/^_+|_+$/g, "");
      const stylesheetText = Array.from(document.styleSheets)
        .map((styleSheet) => {
          try {
            return Array.from(styleSheet.cssRules, (rule) => rule.cssText).join("\n");
          } catch {
            return "";
          }
        })
        .filter(Boolean)
        .join("\n");
      const html = `<!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>${stylesheetText}</style>
            <style>
              @page { size: A4; margin: 0; }
              html, body { margin: 0; padding: 0; background: #fff; }
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            </style>
          </head>
          <body><div class="pdf-export">${reportRootRef.current.outerHTML}</div></body>
        </html>`;
      const token = await auth.currentUser.getIdToken();
      const response = await fetch(PEC_PDF_FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          html,
          projectId:
            reportData?.reportId ||
            reportData?.general?.projectDocId ||
            reportData?.general?.projectId ||
            "",
          fileName: safeFileBase || "inspection-report",
        }),
      });
      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "The server could not generate the PDF.");
      }

      const responseType = response.headers.get("content-type") || "";
      if (!responseType.toLowerCase().includes("application/pdf")) {
        throw new Error("The export service returned a non-PDF response. Redeploy the PDF function and try again.");
      }
      const pdfBlob = await response.blob();
      if ((await pdfBlob.slice(0, 5).text()) !== "%PDF-") {
        throw new Error("The export service returned an invalid PDF file.");
      }
      const downloadUrl = URL.createObjectURL(pdfBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      downloadLink.download = `${safeFileBase || "inspection-report"}.pdf`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (error) {
      console.error("PDF export failed:", error);
      toast.error(error?.message || "Unable to download the PDF.");
    } finally {
      setIsPdfExportMode(false);
      setIsDownloadingPdf(false);
    }
  };
  const reportHeader = (
    <div className="relative px-10 py-4 border-b border-slate-200/80 backdrop-blur-md">
      <div className="border border-slate-400 bg-white/90 p-[2px]">
        <div className="border border-slate-300">
          <div className="grid grid-cols-[140px_1fr_140px] items-center">
            <div className="h-16 border-r border-slate-300 flex items-center justify-center">
              {reportData.general.clientLogo ? (
                <img
                  src={reportData.general.clientLogo}
                  alt="Client"
                  className="h-12 w-auto object-contain"
                />
              ) : (
                <div className="h-8 w-20 border border-slate-300 bg-slate-100" />
              )}
            </div>

            <div className="flex items-center justify-center">
              {resolvedLocationLogo ? (
                <img
                  src={resolvedLocationLogo}
                  alt={
                    reportData?.general?.platform
                      ? `${reportData.general.platform} location`
                      : "Location"
                  }
                  className="h-12 w-auto max-w-[140px] object-contain"
                />
              ) : null}
            </div>
            <div className="h-16 border-l border-slate-300 flex items-center justify-center">
              {resolvedCompanyLogo ? (
                <img
                  src={resolvedCompanyLogo}
                  alt="Company logo"
                  className="h-12 w-auto object-contain p-2"
                />
              ) : (
                <div className="h-8 w-20 border border-slate-300 bg-slate-100" />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
  const pageTwoRevision = reportData?.general?.revision || "";
  const formatMetadataDate = (value) => {
    if (!value) return "";
    const date =
      typeof value?.toDate === "function"
        ? value.toDate()
        : value instanceof Date
          ? value
          : new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
  };
  const inspectionStartDate = formatMetadataDate(
    reportData?.general?.inspectionStartDate ||
    reportData?.inspection?.startDate ||
    reportData?.general?.startDate ||
    location.state?.preFill?.inspectionStartedAt ||
    reportData?.general?.date,
  );
  const inspectionCompletionDate = formatMetadataDate(
    reportData?.general?.inspectionCompletionDate ||
    reportData?.general?.completionDate ||
    reportData?.inspection?.completionDate ||
    reportData?.inspection?.endDate ||
    location.state?.preFill?.inspectionEndDate ||
    location.state?.preFill?.inspectionCompletedAt,
  );
  const approvedAtDate = formatMetadataDate(
    reportData?.approvedAt || reportData?.general?.approvedAt,
  );
  const reportNumber = reportData?.general?.reportNum || "N/A";
  const populatedObservations = (reportData?.observations || []).filter((obs) =>
    [
      obs.title,
      obs.refSn,
      obs.equipmentId,
      obs.equipmentDescription,
      obs.pageNo,
      obs.description,
      obs.photo,
      obs.photoNote,
    ].some((value) => String(value || "").trim()),
  );
  const populatedChecklist = (reportData?.checklist || []).filter((item) =>
    [
      item.equipmentId,
      item.equipmentDescription,
      item.anomaly,
      item.pageNo,
      item.photo,
      item.photoNote,
    ].some((value) => String(value || "").trim()),
  );
  const populatedPipeSupportPhotos = (reportData?.pipeSupports || []).filter((item) =>
    [
      item.equipmentDescription,
      item.anomaly,
      item.pageNo,
      item.photo,
      item.photoNote,
    ].some((value) => String(value || "").trim()),
  );
  const populatedSpecialConsiderationPhotos = (
    reportData?.specialConsiderations || []
  ).filter((item) =>
    [
      item.equipmentDescription,
      item.anomaly,
      item.pageNo,
      item.photo,
      item.photoNote,
    ].some((value) => String(value || "").trim()),
  );
  const allPhotos = [
    ...normalizeGeneralPhotos(reportData?.general?.generalPhotos)
      .filter((item) => item.photo)
      .map((item) => ({
        id: item.id,
        photo: item.photo,
        galleryTitle: item.caption || "",
        title: item.caption || "",
        galleryNote: item.caption || "",
      })),
    ...populatedChecklist
      .flatMap((item) =>
        normalizePhotoEntries(item).map((entry) => ({
          ...item,
          photo: entry.url,
          galleryTitle:
            item.equipmentId || item.equipmentDescription || "Checklist Item",
          title:
            item.equipmentId || item.equipmentDescription || "Checklist Item",
          galleryNote: entry.note || item.photoNote || item.anomaly || "",
        })),
      ),
    ...populatedPipeSupportPhotos
      .flatMap((item) =>
        normalizePhotoEntries(item).map((entry) => ({
          ...item,
          photo: entry.url,
          galleryTitle: item.equipmentDescription || "Pipe Support",
          title: item.equipmentDescription || "Pipe Support",
          galleryNote: entry.note || item.photoNote || item.anomaly || "",
        })),
      ),
    ...populatedSpecialConsiderationPhotos
      .flatMap((item) =>
        normalizePhotoEntries(item).map((entry) => ({
          ...item,
          photo: entry.url,
          galleryTitle: item.equipmentDescription || "Special Consideration",
          title: item.equipmentDescription || "Special Consideration",
          galleryNote: entry.note || item.photoNote || item.anomaly || "",
        })),
      ),
  ];
  const findingLines = (reportData?.inspection?.findings || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const introductionParagraphs = (reportData?.inspection?.scope || "")
    .split(/\r?\n\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const checklistDisplayItems = populatedChecklist.length
    ? populatedChecklist
    : [
      {
        equipmentDescription:
          "Straight Pipe Runs, Expansion Joints, including where Pipe Rests on Supports",
        anomaly:
          "1. Light corrosion observed on 2nd flange weld and adjacent horizontal line.",
        pageNo: "06",
      },
    ];
  const utmDisplayRows = (reportData?.utm || []).flatMap((group, groupIdx) =>
    (group?.points || []).map((point, pointIdx) => ({
      id: point.id || `${group.id || groupIdx}-${pointIdx}`,
      tml: String(group?.tieIn || "").trim() || `TML-${groupIdx + 1}`,
      position: String(point?.point ?? pointIdx + 1).trim(),
      maxThickness: String(point?.add || "").trim(),
      minThickness: String(point?.min || "").trim(),
      nominalThickness: String(point?.nominal || "").trim(),
      observation: String(point?.observation || "").trim(),
    })),
  );
  const utmDisplayItems = utmDisplayRows.length
    ? utmDisplayRows
    : [
      {
        id: "utm-default-1",
        tml: "A1",
        position: "1",
        maxThickness: "",
        minThickness: "",
        nominalThickness: "",
        observation: "",
      },
    ];
  const populatedSpecialConsiderations = (
    reportData?.specialConsiderations || []
  ).filter((item) =>
    [item.equipmentDescription, item.anomaly, item.pageNo].some((value) =>
      String(value || "").trim(),
    ),
  );
  const specialConsiderationDisplayItems = populatedSpecialConsiderations.length
    ? populatedSpecialConsiderations
    : [
      {
        equipmentDescription: "Injection Points",
        anomaly: "N/A.",
        pageNo: "NA",
      },
      {
        equipmentDescription: "Safety Valve and Associated piping",
        anomaly: "N/A.",
        pageNo: "NA",
      },
    ];
  const checklistPages = paginateTableRowsByContent(checklistDisplayItems, {
    pageCapacity: 40,
    baseUnits: 2.4,
    descriptionDivisor: 58,
    observationDivisor: 100,
    pageRefDivisor: 22,
  });
  const pipeSupportPages = paginateUtmRowsByContent(utmDisplayItems, {
    pageCapacity: 52,
    baseUnits: 2.2,
    observationDivisor: 90,
  });
  const specialConsiderationPages = Array.from(
    {
      length: Math.max(
        1,
        Math.ceil(specialConsiderationDisplayItems.length / 8),
      ),
    },
    (_, idx) =>
      specialConsiderationDisplayItems.slice(idx * 8, (idx + 1) * 8),
  );
  const toRoman = (value) => {
    const map = [
      [10, "X"],
      [9, "IX"],
      [5, "V"],
      [4, "IV"],
      [1, "I"],
    ];
    let num = value;
    let out = "";
    map.forEach(([n, sym]) => {
      while (num >= n) {
        out += sym;
        num -= n;
      }
    });
    return out || String(value);
  };
  const chunkArray = (items, size) => {
    if (!items.length) return [[]];
    return Array.from({ length: Math.ceil(items.length / size) }, (_, idx) =>
      items.slice(idx * size, (idx + 1) * size),
    );
  };
  function paginateTableRowsByContent(
    items,
    {
      pageCapacity = 34,
      baseUnits = 2.6,
      noteReserve = 0,
      descriptionDivisor = 42,
      observationDivisor = 120,
      pageRefDivisor = 18,
    } = {},
  ) {
    if (!items.length) return [[]];

    const estimateUnits = (item) => {
      const descriptionLength = String(
        item?.equipmentDescription || "",
      ).trim().length;
      const observationLength = String(item?.anomaly || "").trim().length;
      const photoRefLength = String(item?.pageNo || "").trim().length;
      return (
        baseUnits +
        Math.ceil(descriptionLength / descriptionDivisor) +
        Math.ceil(observationLength / observationDivisor) +
        Math.ceil(photoRefLength / pageRefDivisor)
      );
    };

    const pages = [];
    let currentPage = [];
    let currentUnits = 0;

    items.forEach((item) => {
      const itemUnits = estimateUnits(item);
      if (currentPage.length && currentUnits + itemUnits > pageCapacity) {
        pages.push(currentPage);
        currentPage = [];
        currentUnits = 0;
      }
      currentPage.push(item);
      currentUnits += itemUnits;
    });

    if (currentPage.length) pages.push(currentPage);
    if (!pages.length) return [[]];

    if (noteReserve > 0) {
      const lastPage = pages[pages.length - 1];
      let lastPageUnits = lastPage.reduce(
        (sum, item) => sum + estimateUnits(item),
        0,
      );

      while (lastPage.length > 1 && lastPageUnits + noteReserve > pageCapacity) {
        const movedItem = lastPage.pop();
        lastPageUnits = lastPage.reduce(
          (sum, item) => sum + estimateUnits(item),
          0,
        );
        pages.push([movedItem]);
      }
    }

    return pages;
  }
  function paginateUtmRowsByContent(
    items,
    {
      pageCapacity = 52,
      baseUnits = 2.2,
      observationDivisor = 90,
    } = {},
  ) {
    if (!items.length) return [[]];

    const estimateUnits = (item) => {
      const observationLength = String(item?.observation || "").trim().length;
      return baseUnits + Math.ceil(observationLength / observationDivisor);
    };

    const pages = [];
    let currentPage = [];
    let currentUnits = 0;

    items.forEach((item) => {
      const itemUnits = estimateUnits(item);
      if (currentPage.length && currentUnits + itemUnits > pageCapacity) {
        pages.push(currentPage);
        currentPage = [];
        currentUnits = 0;
      }
      currentPage.push(item);
      currentUnits += itemUnits;
    });

    if (currentPage.length) pages.push(currentPage);
    return pages.length ? pages : [[]];
  }
  const splitTextIntoPageChunks = (text, maxChars = 2600) => {
    const source = String(text || "").trim();
    if (!source) return [""];
    const paragraphs = source.split(/\n\s*\n/).filter(Boolean);
    const chunks = [];
    let current = "";

    paragraphs.forEach((paragraph) => {
      const normalized = paragraph.trim();
      const next = current ? `${current}\n\n${normalized}` : normalized;
      if (next.length <= maxChars) {
        current = next;
        return;
      }

      if (current) {
        chunks.push(current);
        current = "";
      }

      if (normalized.length <= maxChars) {
        current = normalized;
        return;
      }

      const words = normalized.split(/\s+/);
      let wordChunk = "";
      words.forEach((word) => {
        const candidate = wordChunk ? `${wordChunk} ${word}` : word;
        if (candidate.length > maxChars) {
          if (wordChunk) chunks.push(wordChunk);
          wordChunk = word;
        } else {
          wordChunk = candidate;
        }
      });
      if (wordChunk) current = wordChunk;
    });

    if (current) chunks.push(current);
    return chunks.length ? chunks : [source];
  };
  const splitTextIntoLines = (text, fallbackLines = []) => {
    const lines = String(text || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    return lines.length ? lines : fallbackLines;
  };
  const defaultIntroductionParagraphs = [
    "We conducted rigorous  Testing on the 2inch piping at the starboard process area at Module P4 of Usan FPSO.",
  ];
  const defaultExecutiveSummaryLines = [
    "1.0 Heavy corrosion with scale build up was observed on 4th support weld attached to platform structure.",
    "2.0 Moderate corrosion noticed on 2nd pipe support.",
  ];
  const narrativeSections = [

    {
      key: "executive-summary",
      title: "2. Executive Summary",
      items: findingLines.length ? findingLines : defaultExecutiveSummaryLines,
      separator: "\n",
      chunkSize: 1400,
      spacingClass: "mt-12",
      underline: false,
    },
  ];
  const narrativeBlocks = narrativeSections.flatMap((section) =>
    splitTextIntoPageChunks(
      section.items.join(section.separator),
      section.chunkSize,
    ).map((chunk, idx) => ({
      ...section,
      chunk,
      isContinuation: idx > 0,
    })),
  );
  const buildNarrativePages = (blocks, maxCharsPerPage = 3000) => {
    if (!blocks.length) return [[]];
    const pages = [];
    let currentPage = [];
    let currentSize = 0;

    blocks.forEach((block) => {
      // Tune the estimate so long intro text can use more of the page
      // before we force a continuation page.
      const estimatedSize = block.chunk.length + 140;
      if (
        currentPage.length > 0 &&
        currentSize + estimatedSize > maxCharsPerPage
      ) {
        pages.push(currentPage);
        currentPage = [];
        currentSize = 0;
      }
      currentPage.push(block);
      currentSize += estimatedSize;
    });

    if (currentPage.length) pages.push(currentPage);
    return pages.length ? pages : [[]];
  };
  const anomalyReportRows = reportData?.general?.anomalyReport?.length
    ? reportData.general.anomalyReport
    : PEC_ANOMALY_REPORT_DEFAULTS;
  const anomalyReportPageCount = anomalyReportRows.length;
  const scanPlanRows = reportData?.general?.scanPlans?.length
    ? reportData.general.scanPlans
    : PEC_SCAN_PLAN_DEFAULTS;
  const scanPlanPageCount = scanPlanRows.length;
  const scanDataPageCount = 1;
  const scanDataPage = 13 + anomalyReportPageCount + scanPlanPageCount;
  const narrativePages = buildNarrativePages(narrativeBlocks);
  const narrativePageCount = Math.max(1, narrativePages.length);
  const narrativeExtraPages = narrativePageCount - 1;
  const sectionStartPages = narrativePages.reduce((acc, pageBlocks, pageIdx) => {
    pageBlocks.forEach((block) => {
      if (!acc[block.key]) acc[block.key] = pageIdx === 0 ? 3 : pageIdx + 12 + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount;
    });
    return acc;
  }, {});
  const photosPerPage = 4;
  const summaryChunks = chunkArray(populatedObservations, 6);
  const checklistChunks = checklistPages;
  const schematicNoteLines = splitTextIntoLines(
    reportData?.inspection?.schematicNotes,
    ["1. Add the anomaly notes from the form view to display them here."],
  );
  const schematicNotePages = splitTextIntoPageChunks(
    schematicNoteLines.join("\n"),
    900,
  );
  const customSectionPages = (reportData.customSections || []).flatMap(
    (section, idx) =>
      splitTextIntoPageChunks(section.content || "", 2200).map((content, pageIdx) => ({
        ...section,
        pageContent: content,
        sourceIndex: idx,
        chunkIndex: pageIdx,
      })),
  );
  const photoPages = Math.max(1, Math.ceil(allPhotos.length / photosPerPage));
  const photoChunks = Array.from({ length: photoPages }, (_, idx) =>
    allPhotos.slice(idx * photosPerPage, (idx + 1) * photosPerPage),
  );
  const firstPhotoChunk = photoChunks[0] || [];
  const remainingPhotoChunks = photoChunks.slice(1);
  const summaryPage = 10;
  const summaryPageCount = Math.max(1, summaryChunks.length);
  const checklistPage = 12 + narrativePageCount + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount;
  const checklistPageCount = Math.max(1, checklistPages.length);
  const pipeSupportPage = checklistPage + checklistPageCount;
  const pipeSupportPageCount = Math.max(1, pipeSupportPages.length);
  const schematicPage = pipeSupportPage + pipeSupportPageCount;
  const schematicPageCount = 1;
  const pidPage = 4;
  const isoPage = 5;
  const generalInformationPage = 6;
  const calibrationCertificatePage = 7;
  const inspectorCertificatePage = 8;
  const anomalyGuidePage = 9;
  const wallThicknessSummaryPage = 10;
  const scanSummaryPage = 11;
  const inspectedEquipmentPage = schematicPage + 1;
  const customStartPage =
    12 +
    narrativePageCount +
    anomalyReportPageCount +
    scanPlanPageCount +
    scanDataPageCount;
  const customSections = reportData.customSections || [];
  const customPageCount = Math.max(0, customSectionPages.length);
  const basePagesBeforePhotos =
    customStartPage + customPageCount - 1;
  const photoPageStart = basePagesBeforePhotos + 1;
  const photoPageCount = Math.max(1, photoChunks.length);
  const photoPageEnd = photoPageStart + photoPageCount - 1;
  const signaturePage = photoPageEnd + 1;
  const totalPages = signaturePage;
  const standardTocRows = buildPecTocRows(
    anomalyReportPageCount,
    scanPlanPageCount,
    { photoPageStart, photoPageEnd },
  );
  const photographicTocRow = standardTocRows.find(
    (row) => row.description === "Photographic Report",
  );
  const standardTocRowsBeforePhotos = standardTocRows.filter(
    (row) => row.description !== "Photographic Report",
  );
  let customTocIndex = 0;
  const customTocRows = customSections.flatMap((section, idx) => {
    const sectionPages = customSectionPages.filter(
      (page) => page.sourceIndex === idx,
    );
    if (!sectionPages.length) return [];
    customTocIndex += 1;
    const firstSectionPageIndex = customSectionPages.findIndex(
      (page) => page.sourceIndex === idx,
    );
    const sectionStart = firstSectionPageIndex < 0
      ? customStartPage
      : customStartPage + firstSectionPageIndex;
    const sectionEnd = sectionStart + Math.max(0, sectionPages.length - 1);
    return [{
      sn: String(standardTocRowsBeforePhotos.length + customTocIndex),
      description: section.title || `Additional Section ${idx + 1}`,
      required: "Yes",
      page: sectionPages.length > 1 ? `${sectionStart}-${sectionEnd}` : `${sectionStart}`,
    }];
  });
  const tocRows = [
    ...standardTocRowsBeforePhotos,
    ...customTocRows,
    ...(photographicTocRow
      ? [{ ...photographicTocRow, sn: String(standardTocRowsBeforePhotos.length + customTocRows.length + 1) }]
      : []),
    {
      sn: String(standardTocRowsBeforePhotos.length + customTocRows.length + 2),
      description: "Signature",
      required: "Yes",
      page: `${signaturePage}`,
    },
  ];
  return (
    <div
      className={`min-h-screen bg-slate-900 p-4 md:p-8 pb-20 print:p-0 print:bg-white ${isPdfExportMode ? "pdf-export" : ""
        }`}
    >
      <style>{`
        @media print {
          .report-page {
            break-after: page;
            page-break-after: always;
            border: none;
            outline: none;
          }
          .report-page:last-child {
            break-after: auto;
            page-break-after: auto;
          }
          .allow-split {
            break-inside: auto;
            page-break-inside: auto;
          }
          .split-block {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .repeat-footer {
            display: block;
            position: fixed;
            left: 20mm;
            right: 20mm;
            bottom: 12mm;
          }
        }
        .repeat-footer {
          display: none;
        }
        .report-page {
          border: 2px solid #94a3b8;
          outline: 1px solid #cbd5f5;
          outline-offset: -6px;
          background-color: #ffffff;
          color: #111827;
          font-family: Arial, sans-serif;
          font-size: 9pt;
        }
        .report-page * {
          font-family: Arial, sans-serif !important;
        }
        .report-page h1,
        .report-page h2,
        .report-page h3,
        .report-page h4,
        .report-page h5,
        .report-page h6 {
          font-size: 9pt !important;
          font-weight: 700;
        }
        .report-page h2 {
          color: #173f62 !important;
          letter-spacing: 0.015em;
          padding-bottom: 4px;
          text-decoration: none !important;
          border-bottom: 1px solid #cbd5e1;
        }
        .report-page p,
        .report-page li {
          font-size: 9pt !important;
        }
        .report-page table {
          border-collapse: collapse;
          font-family: Arial, sans-serif !important;
          font-size: 9pt !important;
        }
        .report-page table th,
        .report-page table td {
          font-family: Arial, sans-serif !important;
          font-size: 9pt !important;
        }
        .report-page table thead th {
          background-color: #e8eef4 !important;
          border-color: #64748b !important;
          color: #1f3448 !important;
          font-size: inherit !important;
          line-height: 1.25;
          padding: 4px;
          vertical-align: middle;
        }
        .report-page table.pec-scan-details-table thead th {
          font-size: 7.5pt !important;
          line-height: 1.1 !important;
          padding: 2px 1px !important;
          white-space: normal !important;
          overflow-wrap: anywhere;
          word-break: normal;
        }
        .report-page table.pec-scan-details-table thead th:first-child,
        .report-page table.pec-scan-details-table thead th[rowspan] {
          vertical-align: middle;
        }
        .report-page table td {
          border-color: #64748b;
          vertical-align: middle;
        }
        .report-page .pdf-placeholder {
          display: flex !important;
          border-color: #94a3b8 !important;
          background-color: #f8fafc !important;
          color: #64748b !important;
          font-family: Arial, sans-serif;
          font-size: 9pt !important;
          letter-spacing: 0.12em !important;
          line-height: 1.5;
        }
        .pdf-export .report-page {
          border: none !important;
          outline: none !important;
          box-shadow: none !important;
        }
        .pdf-export .pdf-keep-with-next {
          break-after: avoid !important;
          page-break-after: avoid !important;
        }
        .pdf-export table,
        .pdf-export .split-block,
        .pdf-export .pdf-avoid-break {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
      `}</style>
      {!hideControls && (
        <div className="max-w-4xl mx-auto mb-6 flex justify-between items-center print:hidden">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
          >
            <ChevronLeft size={18} /> Back
          </button>
          <div className="flex gap-3">
            <button
              onClick={() => window.print()}
              className="bg-slate-800 text-white px-5 py-2 rounded-sm font-bold flex items-center gap-2 border border-slate-700"
            >
              <Printer size={16} /> Print
            </button>
            <button
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="bg-orange-600 hover:bg-orange-700 text-white px-5 py-2 rounded-sm font-bold flex items-center gap-2 shadow-lg shadow-orange-900/20"
            >
              <FileDown size={16} /> {isDownloadingPdf ? "Generating..." : "Save as PDF"}
            </button>
          </div>
        </div>
      )}

      <div ref={reportRootRef} className="max-w-[210mm] w-full mx-auto space-y-0 px-2 sm:px-0">
        <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
          <div className="relative grid grid-cols-3 items-center gap-4 px-12 py-6 border-b border-slate-200/80 backdrop-blur-md">
            <div className="flex items-center justify-start">
              {reportData.general.clientLogo ? (
                <img
                  src={reportData.general.clientLogo}
                  alt="Client"
                  className="h-12 w-auto object-contain"
                />
              ) : (
                <div className="h-10 w-24 rounded-lg border border-slate-300" />
              )}
            </div>
            <div className="flex items-center justify-center">
              {resolvedLocationLogo ? (
                <img
                  src={resolvedLocationLogo}
                  alt={
                    reportData?.general?.platform
                      ? `${reportData.general.platform} location`
                      : "Location"
                  }
                  className="h-12 w-auto max-w-[140px] object-contain"
                />
              ) : null}
            </div>
            <div className="flex items-center justify-end">
              {resolvedCompanyLogo ? (
                <img
                  src={resolvedCompanyLogo}
                  alt="Company logo"
                  className="h-12 w-auto object-contain"
                />
              ) : (
                <div className="h-10 w-24 rounded-lg border border-slate-300" />
              )}
            </div>
          </div>
          <div className="writeup flex flex-1 flex-col justify-center text-center">
            <div className="relative flex flex-col items-center justify-center px-10 text-center">
              <div className="mx-auto flex w-full max-w-[190mm] flex-col items-center text-center">
                <div className="mt-2 text-[10px] font-bold uppercase tracking-[0.45em] text-black">
                  Asset Integrity Inspection
                </div>

                <div className="mt-16 text-[45px] font-extrabold leading-[1.08] tracking-tight text-blue-700">
                  Pulsed Eddy Current (PEC) Inspection
                </div>
                <div className="mt-4 text-[45px] font-extrabold leading-none tracking-tight text-blue-700">
                  Report
                </div>
                <div className="mt-8 h-[3px] w-32 rounded-full border-t border-slate-300" />
                <div className="mt-8  font-semibold uppercase tracking-[0.35em] text-slate-600">
                  REPORT NO: {reportData?.general?.reportNum || "XXXXXX"}
                </div>
              </div>
            </div>
            <div className="mt-12 w-full px-6">
              <table className="mx-auto w-full table-fixed border-collapse text-[12px] leading-tight text-black">
                <colgroup>
                  <col className="w-[18%]" />
                  <col className="w-[32%]" />
                  <col className="w-[18%]" />
                  <col className="w-[32%]" />
                </colgroup>
                <tbody>
                  <tr className="bg-white">
                    <td className=" border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      REVISION
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700 font-semibold">
                      {pageTwoRevision}
                    </td>
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      INSPECTION START DATE
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700 font-semibold">
                      {inspectionStartDate}
                    </td>
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      INSPECTION COMPLETION DATE
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700 font-semibold">
                      {approvedAtDate}
                    </td>
                   <td  className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      EQUIPMENT DESCRIPTION
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700 font-semibold">
                      {reportData?.general?.equipment || ""}
                    </td>
                   </tr>
                  <tr className="bg-white">
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      REPORT PREPARED BY
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700 font-semibold">
                      {reportData?.signoff?.inspector || reportData?.general?.inspectorName || ""}
                      {reportData?.signoff?.inspectorSignature ? "Signed" : ""}
                    </td>
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      REVIEWED BY
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700 font-semibold">
                      {reportData?.signoff?.reviewer || reportData?.signoff?.supervisor || ""}
                      {reportData?.signoff?.reviewerSignature ? "Signed" : ""}
                    </td>
                  </tr>
                  <tr className="bg-white">
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      APPROVED BY
                    </td>
                    <td colSpan={3} className="border border-black px-2 py-2 text-blue-700 font-semibold">
                      {reportData?.signoff?.manager || ""}
                      {reportData?.signoff?.managerSignature ? "Signed" : ""}
                    </td>
                  </tr>
                </tbody>
              </table>

            </div>
          </div>
        </div>

        <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
          {reportHeader}
          <div className="relative flex-1 px-12 pt-2">
            <div className="mx-auto w-full mt-4">
              <h2 className="text-center text-[18px] font-black uppercase underline text-blue-900">
                Table of Contents
              </h2>
              <table className="pdf-avoid-break mt-6 w-full border-collapse text-[12px] text-black">
                <thead className="bg-slate-300">
                  <tr className="bg-slate-300">
                    <th className="w-[7%] border border-black p-2 text-center">
                      S/N
                    </th>
                    <th className="w-[53%] border border-black p-2 text-center">Description
                    </th>
                    <th className="w-[22%] border border-black p-2 text-center">Required Yes/No
                    </th>
                    <th className="w-[18%] border border-black p-2 text-center">Page No
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tocRows.map((row) => (
                    <tr key={row.sn} className="bg-white">
                      <td className="border border-black p-2 text-center">
                        {row.sn}
                      </td>
                      <td className="border border-black p-2">{row.description}
                      </td>
                      <td className="border border-black p-2 text-center">
                        {row.required}
                      </td>
                      <td className="border border-black p-2 text-center">
                        {row.page}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 space-y-4 text-[10px] text-black">
                <table className="w-full table-fixed border-collapse">
                  <colgroup>
                    <col className="w-[4%]" />
                    <col className="w-[25%]" />
                    <col className="w-[71%]" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th colSpan={3} className="border border-black bg-slate-300 px-2 py-1 text-left text-[12px] font-bold">
                        Reference Documents\Work Instruction
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reportData?.referenceDocuments || PEC_REFERENCE_DOCUMENT_ROWS).map((row, index) => (
                      <tr key={row.description}>
                        <td className="border border-black px-2 py-1 text-center">{index + 1}</td>
                        <td className="border border-black px-2 py-1">{row.description}</td>
                        <td className="border border-black px-2 py-1">{row.reference}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <table className="w-full table-fixed border-collapse">
                  <colgroup>
                    <col className="w-[4%]" />
                    <col className="w-[25%]" />
                    <col className="w-[71%]" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th colSpan={3} className="border border-black bg-slate-300 px-2 py-1 text-left text-[12px] font-bold">
                        Inspection Standard/Criteria
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reportData?.inspectionCriteria || PEC_INSPECTION_CRITERIA_ROWS).map((row, index) => (
                      <tr key={row.standard}>
                        <td className="border border-black px-2 py-1 text-center">{index + 1}</td>
                        <td className="border border-black px-2 py-1">{row.standard}</td>
                        <td className="border border-black px-2 py-1">{row.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="relative mt-auto px-12 pb-8">
            <div className="pt-6 border-t-2 border-slate-900/80 text-center">
              <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                ORIGINAL
              </p>
            </div>
            <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
              Page 2 of {totalPages}
            </div>
          </div>
        </div>

        {narrativePages.map((pageBlocks, pageIdx) => (
          <React.Fragment key={`narrative-page-${pageIdx}`}>
            <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
              {reportHeader}

              <div className="relative flex-1 px-10 pt-14 pb-10">
                <div className="mx-auto flex h-full max-w-[185mm] flex-col text-[#0a58b5]">
                  {pageBlocks.map((block, blockIdx) => {
                    const blockLines = block.chunk
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean);
                    const nextBlock = pageBlocks[blockIdx + 1];
                    const mergesWithNext =
                      nextBlock &&
                      nextBlock.key === block.key &&
                      nextBlock.isContinuation;

                    return (
                      <section
                        key={`${block.key}-${pageIdx}-${blockIdx}`}
                        className={
                          block.isContinuation
                            ? ""
                            : blockIdx === 0
                              ? ""
                              : block.spacingClass
                        }
                      >
                        {["introduction", "executive-summary"].includes(
                          block.key,
                        ) ? (
                          <table
                            className={`w-full border-collapse ${block.isContinuation
                                ? mergesWithNext
                                  ? "mt-0"
                                  : "mt-0"
                                : mergesWithNext
                                  ? "mt-2"
                                  : "mt-2"
                              }`}
                          >
                            <tbody>
                              {!block.isContinuation && (
                                <tr>
                                  <th className="bg-blue-900 px-4 py-3 text-center text-[18px] font-bold uppercase text-white">
                                    {block.title}
                                  </th>
                                </tr>
                              )}
                              <tr className="bg-slate-50">
                                <td className="px-4 py-3 align-top">
                                  <div
                                    className={`text-[14px] leading-7 text-blue-900 ${block.key === "introduction"
                                        ? "space-y-6"
                                        : "space-y-2 pl-5"
                                      }`}
                                  >
                                    {blockLines.map((line, idx) => (
                                      <p
                                        key={`${block.key}-line-${pageIdx}-${idx}`}
                                        className="text-left text-black"
                                      >
                                        {line}
                                      </p>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        ) : (
                          <>
                            <div
                              className={`text-[14px] leading-7 text-blue-900 ${block.isContinuation ? "" : "mt-4"
                                } ${block.key === "introduction"
                                  ? "space-y-6 text-blue-900"
                                  : "space-y-2 pl-5"
                                }`}
                            >
                              {blockLines.map((line, idx) => (
                                <p
                                  key={`${block.key}-line-${pageIdx}-${idx}`}
                                  className="text-left text-black"
                                >
                                  {line}
                                </p>
                              ))}
                            </div>
                          </>
                        )}
                      </section>
                    );
                  })}
                </div>
              </div>

              <div className="relative mt-auto px-12 pb-8">
                <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                  <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                    ORIGINAL
                  </p>
                </div>
                <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                  Page {pageIdx === 0 ? 3 : pageIdx + 12 + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount} of {totalPages}
                </div>
              </div>
            </div>
            {pageIdx === 0 ? (
              <>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-8 pt-8 pb-8">
                    <div className="mx-auto flex h-full max-w-[190mm] flex-col">
                      <h2 className="text-center text-[18px] font-bold uppercase underline text-blue-900">
                        {reportData?.inspection?.pidTitle || "P&ID Drawing"}
                      </h2>
                      <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-5">
                        {reportData?.general?.pidImage ? (
                          <div className="flex h-full flex-col">
                            <img
                              src={reportData.general.pidImage}
                              alt="P&ID drawing"
                              className="h-full max-h-[190mm] w-full object-contain"
                            />
                            {String(reportData?.general?.pidImageNote || "").trim() ? (
                              <div className="mt-4 border border-slate-300 px-4 py-3 text-[11px] leading-5 text-black">
                                {reportData.general.pidImageNote}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="pdf-placeholder flex h-full min-h-[180mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                            Upload P&amp;ID drawing in the form view
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-8">
                    <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                      <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p>
                    </div>
                    <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                      Page {pidPage} of {totalPages}
                    </div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-8 pt-8 pb-8">
                    <div className="mx-auto flex h-full max-w-[190mm] flex-col">
                      <h2 className="text-center text-[18px] font-bold uppercase underline text-blue-900">
                        ISO Drawings
                      </h2>
                      <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-5">
                        {reportData?.general?.isoImage ? (
                          <div className="flex h-full flex-col">
                            <img
                              src={reportData.general.isoImage}
                              alt="ISO drawing"
                              className="h-full max-h-[190mm] w-full object-contain"
                            />
                            {String(reportData?.general?.isoImageNote || "").trim() ? (
                              <div className="mt-4 border border-slate-300 px-4 py-3 text-[11px] leading-5 text-black">
                                {reportData.general.isoImageNote}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="pdf-placeholder flex h-full min-h-[180mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                            Upload ISO drawing in the form view
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-8">
                    <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                      <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p>
                    </div>
                    <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                      Page {isoPage} of {totalPages}
                    </div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-2 pt-2 pb-2">
                    <div className="mx-auto w-full max-w-[200mm]">
                      <table className="w-full table-fixed border-collapse text-[9px] leading-tight text-black">
                        <colgroup>
                          <col className="w-[24%]" /><col className="w-[26%]" />
                          <col className="w-[25%]" /><col className="w-[25%]" />
                        </colgroup>
                        <tbody>
                          <tr><th colSpan={4} className="border border-black bg-cyan-500 px-2 py-2 text-center text-[13px] uppercase">General Information</th></tr>
                          <tr><th colSpan={4} className="border border-black bg-orange-500 px-2 py-1 text-center uppercase">Equipment Details</th></tr>
                          <tr><InfoLabel>Manufacturer</InfoLabel><InfoValue>{generalInformation.equipmentDetails.manufacturer}</InfoValue><InfoLabel>Model</InfoLabel><InfoValue>{generalInformation.equipmentDetails.model}</InfoValue></tr>
                          <tr><InfoLabel>Equipment Serial No.</InfoLabel><InfoValue>{generalInformation.equipmentDetails.serialNumber}</InfoValue><InfoLabel>Probe Type</InfoLabel><InfoValue>{generalInformation.equipmentDetails.probeType}</InfoValue></tr>
                          <tr><InfoLabel>Probe S/N</InfoLabel><InfoValue>{generalInformation.equipmentDetails.probeSerialNumber}</InfoValue><InfoLabel>Cable Length</InfoLabel><InfoValue>{generalInformation.equipmentDetails.cableLength}</InfoValue></tr>
                          <tr><InfoLabel>Equipment Cal Date</InfoLabel><InfoValue>{generalInformation.equipmentDetails.calibrationDate}</InfoValue><InfoLabel>Cal Due Date</InfoLabel><InfoValue>{generalInformation.equipmentDetails.calibrationDueDate}</InfoValue></tr>

                          <tr><th colSpan={4} className="border border-black bg-orange-500 px-2 py-1 text-center uppercase">System Settings</th></tr>
                          <tr><InfoLabel>Channel</InfoLabel><InfoValue>{generalInformation.systemSettings.channel}</InfoValue><InfoLabel>Averaging Sample</InfoLabel><InfoValue>{generalInformation.systemSettings.averagingSample}</InfoValue></tr>
                          <tr><InfoLabel>Scan Mode</InfoLabel><InfoValue>{generalInformation.systemSettings.scanMode}</InfoValue><InfoLabel>Pulse Width (ns)</InfoLabel><InfoValue>{generalInformation.systemSettings.pulseWidth}</InfoValue></tr>
                          <tr><InfoLabel>Gain</InfoLabel><InfoValue>{generalInformation.systemSettings.gain}</InfoValue><InfoLabel>Probe Angle</InfoLabel><InfoValue>{generalInformation.systemSettings.probeAngle}</InfoValue></tr>
                          <tr><InfoLabel>Data Acquisition Mode</InfoLabel><InfoValue>{generalInformation.systemSettings.dataAcquisitionMode}</InfoValue><InfoLabel>Digitization Rate (MHz)</InfoLabel><InfoValue>{generalInformation.systemSettings.digitizationRate}</InfoValue></tr>
                          <tr><InfoLabel>Low Pass Filter (MHz)</InfoLabel><InfoValue>{generalInformation.systemSettings.lowPassFilter}</InfoValue><InfoLabel>High Pass Filter (MHz)</InfoLabel><InfoValue>{generalInformation.systemSettings.highPassFilter}</InfoValue></tr>
                          <tr><InfoLabel>A/D Delay (...)</InfoLabel><InfoValue>{generalInformation.systemSettings.adDelay}</InfoValue><InfoLabel>A/D Width (...)</InfoLabel><InfoValue>{generalInformation.systemSettings.adWidth}</InfoValue></tr>

                          <tr><th colSpan={4} className="border border-black bg-orange-500 px-2 py-1 text-center uppercase">Component Details</th></tr>
                          <tr><InfoLabel>Manufacturer</InfoLabel><InfoValue>{generalInformation.componentDetails.manufacturer}</InfoValue><InfoLabel>Manufactured Date</InfoLabel><InfoValue>{generalInformation.componentDetails.manufacturedDate}</InfoValue></tr>
                          <tr><InfoLabel>Material</InfoLabel><InfoValue>{generalInformation.componentDetails.material}</InfoValue><InfoLabel>Operating Fluid</InfoLabel><InfoValue>{generalInformation.componentDetails.operatingFluid}</InfoValue></tr>
                          <tr><InfoLabel>Outer Diameter</InfoLabel><InfoValue>{generalInformation.componentDetails.outerDiameter}</InfoValue><InfoLabel>Operating Pressure (Bars)</InfoLabel><InfoValue>{generalInformation.componentDetails.operatingPressure}</InfoValue></tr>
                          <tr><InfoLabel>Schedule / Nominal</InfoLabel><InfoValue>{generalInformation.componentDetails.scheduleNominal}</InfoValue><InfoLabel>Operation Temperature (C)</InfoLabel><InfoValue>{generalInformation.componentDetails.operationTemperature}</InfoValue></tr>

                          <tr><th colSpan={4} className="border border-black bg-orange-500 px-2 py-1 text-center uppercase">Inspection Result</th></tr>
                          <tr><InfoLabel>Inspection Start Date</InfoLabel><InfoValue>{generalInformation.inspectionResult.startDate}</InfoValue><InfoLabel>Inspection End Date</InfoLabel><InfoValue>{generalInformation.inspectionResult.endDate}</InfoValue></tr>
                          <tr><InfoLabel>Sizing Algorithm</InfoLabel><InfoValue>{generalInformation.inspectionResult.sizingAlgorithm}</InfoValue><InfoLabel>Acceptance Code</InfoLabel><InfoValue>{generalInformation.inspectionResult.acceptanceCode}</InfoValue></tr>
                          {[["Results", "results"], ["Comments", "comments"], ["Recommendations", "recommendations"]].map(([label, key]) => (
                            <tr key={key}><InfoLabel className="font-bold">{label}:</InfoLabel><td colSpan={3} className="h-8 border border-black px-2 py-1 align-top whitespace-pre-wrap">{generalInformation.inspectionResult[key]}</td></tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mt-1 border border-black px-1 py-1 text-[8px] leading-tight">
                        <strong>Note:</strong> {generalInformation.note}
                      </p>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {generalInformationPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-8 pt-8 pb-8">
                    <div className="mx-auto flex h-full max-w-[190mm] flex-col">
                      <h2 className="text-center text-[18px] font-bold uppercase underline text-blue-900">
                        Equipment Calibration Certificate
                      </h2>
                      <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-5">
                        {reportData?.general?.equipmentCalibrationCertificate ? (
                          <div className="flex h-full flex-col">
                            <img
                              src={reportData.general.equipmentCalibrationCertificate}
                              alt="Equipment calibration certificate"
                              className="h-full max-h-[190mm] w-full object-contain"
                            />
                            {String(reportData?.general?.equipmentCalibrationCertificateNote || "").trim() ? (
                              <div className="mt-4 border border-slate-300 px-4 py-3 text-[11px] leading-5 text-black">
                                {reportData.general.equipmentCalibrationCertificateNote}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="pdf-placeholder flex h-full min-h-[180mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                            Upload equipment calibration certificate in the form view
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-8">
                    <div className="pt-6 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {calibrationCertificatePage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-8 pt-8 pb-8">
                    <div className="mx-auto flex h-full max-w-[190mm] flex-col">
                      <h2 className="text-center text-[18px] font-bold uppercase underline text-blue-900">
                        Inspector Certificate
                      </h2>
                      <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-5">
                        {reportData?.general?.inspectorCertificate ? (
                          <div className="flex h-full flex-col">
                            <img
                              src={reportData.general.inspectorCertificate}
                              alt="Inspector certificate"
                              className="h-full max-h-[190mm] w-full object-contain"
                            />
                            {String(reportData?.general?.inspectorCertificateNote || "").trim() ? (
                              <div className="mt-4 border border-slate-300 px-4 py-3 text-[11px] leading-5 text-black">
                                {reportData.general.inspectorCertificateNote}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="pdf-placeholder flex h-full min-h-[180mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                            Upload inspector certificate in the form view
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-8">
                    <div className="pt-6 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {inspectorCertificatePage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-2 pt-2 pb-2">
                    <div className="mx-auto w-full max-w-[205mm]">
                      <table className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                        <colgroup>
                          <col className="w-[10%]" />
                          <col className="w-[34%]" />
                          <col className="w-[26%]" />
                          <col className="w-[30%]" />
                        </colgroup>
                        <thead>
                          <tr>
                            <th colSpan={4} className="border border-black bg-gray-300 px-2 py-2 text-center text-[12px] font-bold uppercase">Anomaly Guide Summary</th>
                          </tr>
                          <tr className="bg-gray-200 text-[9px] uppercase">
                            <th className="border border-black px-1 py-2">Damage Class</th>
                            <th className="border border-black px-1 py-2">Classification</th>
                            <th className="border border-black px-1 py-2">General Description</th>
                            <th className="border border-black px-1 py-2">Action to Take</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(reportData?.general?.anomalyGuide?.rows || PEC_ANOMALY_GUIDE_DEFAULTS.rows).map((row, index) => (
                            <tr key={`report-anomaly-guide-${index}`}>
                              <td className="border border-black px-1 py-2 text-center font-semibold" style={{ backgroundColor: row.color || PEC_ANOMALY_GUIDE_DEFAULTS.rows[index]?.color }}>{row.damageClass}</td>
                              <td className="border border-black px-1 py-2 align-middle whitespace-pre-wrap">{row.classification}</td>
                              <td className="border border-black px-2 py-2 text-center font-semibold" style={{ backgroundColor: row.color || PEC_ANOMALY_GUIDE_DEFAULTS.rows[index]?.color }}>{row.generalDescription}</td>
                              <td className="border border-black bg-[#78923b] px-1 py-2 text-center font-bold uppercase">{row.action}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mt-2 border border-black px-1 py-2 whitespace-pre-wrap text-[8px] leading-tight text-black">
                        <strong>Note:</strong> {reportData?.general?.anomalyGuide?.note || PEC_ANOMALY_GUIDE_DEFAULTS.note}
                      </p>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-6">
                    <div className="pt-4 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-3 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {anomalyGuidePage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-2 pt-2 pb-2">
                    <div className="mx-auto w-full max-w-[205mm]">
                      <table className="w-full table-fixed border-collapse text-[10px] leading-tight text-black">
                        <colgroup>
                          <col className="w-[14%]" />
                          <col className="w-[14%]" />
                          <col className="w-[9%]" />
                          <col className="w-[12%]" />
                          <col className="w-[13%]" />
                          <col className="w-[11%]" />
                          <col className="w-[27%]" />
                        </colgroup>
                        <thead>
                          <tr>
                            <th colSpan={7} className="border-y-2 border-green-800 px-2 py-2 text-center font-serif text-[18px] font-bold uppercase">Summary</th>
                          </tr>
                          <tr className="bg-gray-100 font-serif text-[11px]">
                            <th className="border border-black px-2 py-2">Anomaly Number</th>
                            <th className="border border-black px-2 py-2">Component</th>
                            <th className="border border-black px-2 py-2">Size</th>
                            <th className="border border-black px-2 py-2">Min measured thickness (mm)</th>
                            <th className="border border-black px-2 py-2">Acceptable wall thickness (mm)</th>
                            <th className="border border-black px-2 py-2">Nominal wall thickness (mm)</th>
                            <th className="border border-black px-2 py-2">Remarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(reportData?.general?.wallThicknessSummary || PEC_WALL_THICKNESS_SUMMARY_DEFAULTS).map((row, index) => (
                            <tr key={`report-wall-summary-${index}`} className="h-[16mm]">
                              <td className="border border-black px-2 py-2 text-center">{row.anomalyNumber}</td>
                              <td className="border border-black px-2 py-2">{row.component}</td>
                              <td className="border border-black px-2 py-2 text-center">{row.size}</td>
                              <td className="border border-black px-2 py-2 text-center">{row.minMeasuredThickness}</td>
                              <td className="border border-black px-2 py-2 text-center">{row.acceptableWallThickness}</td>
                              <td className="border border-black px-2 py-2 text-center">{row.nominalWallThickness}</td>
                              <td className="border border-black px-2 py-2">{row.remarks}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-6">
                    <div className="pt-4 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-3 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {wallThicknessSummaryPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-1 pt-2 pb-2">
                    <div className="mx-auto w-full">
                      <table className="w-full table-fixed border-collapse text-[7px] leading-tight text-black">
                        <colgroup><col className="w-[7%]" /><col className="w-[17%]" /><col className="w-[29%]" /><col className="w-[15%]" /><col className="w-[20%]" /><col className="w-[12%]" /></colgroup>
                        <thead>
                          <tr><th colSpan={6} className="border border-black bg-gray-300 px-1 py-1 text-center text-[9px] font-bold uppercase">Scan Summary<br />Measurement Details</th></tr>
                          <tr className="bg-gray-100 text-center font-bold">
                            {["SN", "ZONE No.", "COMPONENT", "COMPONENT SIZE (dia)", "Number of Scan Measurements", "Anomaly No."].map((label) => <th key={label} className="border border-black px-1 py-2">{label}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {(reportData?.general?.scanSummary?.measurementDetails || PEC_SCAN_MEASUREMENT_DEFAULTS).map((row, index) => (
                            <tr key={`report-scan-measurement-${index}`} className="h-[8mm]">
                              <td className="border border-black px-1 text-center">{index + 1}</td><td className="border border-black px-1">{row.zoneNo}</td><td className="border border-black px-1">{row.component}</td><td className="border border-black px-1 text-center">{row.componentSize}</td><td className="border border-black px-1 text-center">{row.scanMeasurements}</td><td className="border border-black px-1 text-center">{row.anomalyNo}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <table className="pec-scan-details-table mt-1 w-full table-fixed border-collapse text-[9pt] leading-tight text-black">
                        <colgroup>
                          {["6%", "7%", "7%", "9%", "9%", "7%", "9%", "8%", "8%", "8%", "7%", "8%", "7%"].map((width, index) => (
                            <col key={`scan-col-${index}`} style={{ width }} />
                          ))}
                        </colgroup>
                        <thead>
                          <tr><th colSpan={13} className="border border-black bg-gray-300 px-1 py-1 text-center text-[8px] font-bold uppercase">Scan Details</th></tr>
                          <tr className="bg-gray-100 text-center font-bold">
                            <th rowSpan={2} className="border border-black px-0.5 py-1">ZONE NUMBER</th>
                            <th colSpan={2} className="border border-black px-0.5 py-1">Scan Area</th>
                            <th colSpan={2} className="border border-black px-0.5 py-1">MIN. WALL THK LOCATION</th>
                            {["NOMINAL THK", "CORROSION ALLOWANCE (mm)", "MIN. WALL THK. (mm)", "MAX. WALL THK. (mm)", "AVG. THK. (mm)", "DIMINUTION", "% DIMINUTION", "RESULT"].map((label) => <th key={label} rowSpan={2} className="border border-black px-0.5 py-1">{label}</th>)}
                          </tr>
                          <tr className="bg-gray-100 text-center font-bold"><th className="border border-black px-0.5 py-1">AXIAL SIZE (mm)</th><th className="border border-black px-0.5 py-1">CIRC. SIZE (mm)</th><th className="border border-black px-0.5 py-1">AXIAL LOCATION (mm)</th><th className="border border-black px-0.5 py-1">CIRC. LOCATION (mm)</th></tr>
                        </thead>
                        <tbody>
                          {(reportData?.general?.scanSummary?.scanDetails || PEC_SCAN_DETAIL_DEFAULTS).map((row, index) => (
                            <tr key={`report-scan-detail-${index}`} className="h-[12mm] text-center">
                              <td className="border border-black px-0.5">{row.zoneNumber}</td><td className="border border-black px-0.5">{row.axialSize}</td><td className="border border-black px-0.5">{row.circumferentialSize}</td><td className="border border-black px-0.5">{row.axialLocation}</td><td className="border border-black px-0.5">{row.circumferentialLocation}</td><td className="border border-black px-0.5">{row.nominalThickness}</td><td className="border border-black px-0.5">{row.corrosionAllowance}</td><td className="border border-black bg-[#c7d9a4] px-0.5">{row.minWallThickness}</td><td className="border border-black bg-[#c7d9a4] px-0.5">{row.maxWallThickness}</td><td className="border border-black bg-[#c7d9a4] px-0.5">{row.averageThickness}</td><td className="border border-black px-0.5">{row.diminution}</td><td className="border border-black px-0.5">{row.percentDiminution}</td><td className={`border border-black px-0.5 text-[7px] font-bold ${row.result === "Accept" ? "bg-green-600" : "bg-red-600"}`}>{row.result}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <table className="mt-1 ml-auto w-[46%] table-fixed border-collapse text-[7px] leading-tight text-black">
                        <thead><tr><th colSpan={2} className="border border-black px-1 py-0.5 text-center">LEGEND</th></tr></thead>
                        <tbody>
                          <tr><td className="w-[18%] border border-black bg-[#c7d9a4] px-1 py-1"></td><td className="border border-black px-1 py-1 text-center">Reading ≥ (Nominal Thickness - CA)</td></tr>
                          <tr><td className="border border-black bg-[#fff2b2] px-1 py-1"></td><td className="border border-black px-1 py-1 text-center">Reading &lt; Nominal Thickness but ≥ (Nominal - CA)</td></tr>
                          <tr><td className="border border-black bg-[#d99696] px-1 py-1"></td><td className="border border-black px-1 py-1 text-center">Reading &lt; (Nominal Thickness - CA)</td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {scanSummaryPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-1 pt-2 pb-2">
                    <div className="mx-auto w-full max-w-[205mm]">
                      <table className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                        <colgroup><col className="w-[5%]" /><col className="w-[20%]" /><col className="w-[5%]" /><col className="w-[10%]" /><col className="w-[5%]" /><col className="w-[50%]" /></colgroup>
                        <thead><tr><th colSpan={6} className="border-y-2 border-green-800 px-2 py-1 text-center text-[11px] font-bold uppercase">Piping Checklist<br />General</th></tr></thead>
                        <tbody>
                          {(reportData?.general?.pipingChecklist || PEC_PIPING_CHECKLIST_DEFAULTS).map((row, index, rows) => (
                            <React.Fragment key={row.id || `piping-report-${index}`}>
                              {index === 0 || rows[index - 1]?.section !== row.section ? <tr><th colSpan={6} className="border border-black bg-gray-300 px-2 py-1 text-center text-[9px] font-bold uppercase">{row.section}</th></tr> : null}
                              <tr className="h-[7.5mm]">
                                <td className="border border-black px-1 text-center">{index + 1}</td>
                                <td className="border border-black px-1">{row.description}</td>
                                {["OK", "ANOMALY", "NA"].map((status) => <td key={status} className="border border-black px-1 text-center">{row.status === status ? status : ""}</td>)}
                                <td className="border border-black px-1">{row.remarks}</td>
                              </tr>
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page 12 of {totalPages}</div>
                  </div>
                </div>
                {anomalyReportRows.map((row, index) => (
                  <div key={row.id || `anomaly-report-page-${index}`} className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                    {reportHeader}
                    <div className="relative flex-1 px-2 pt-2 pb-2">
                      <div className="mx-auto w-full max-w-[205mm]">
                        <table className="w-full table-fixed border-collapse text-[10px] leading-tight text-black">
                          <colgroup><col className="w-[14%]" /><col className="w-[14%]" /><col className="w-[26%]" /><col className="w-[27%]" /><col className="w-[27%]" /></colgroup>
                          <thead>
                            <tr><th colSpan={5} className="border-y-2 border-green-800 bg-[#d9edf2] px-2 py-2 text-center text-[12px] font-bold uppercase">Anomaly Report</th></tr>
                            <tr className="bg-gray-200 text-center text-[10px] font-bold uppercase">
                              <th className="border border-black px-1 py-2">Anomaly No.</th>
                              <th className="border border-black px-1 py-2">Damage Class</th>
                              <th className="border border-black px-1 py-2">Component</th>
                              <th className="border border-black px-1 py-2">Comment</th>
                              <th className="border border-black px-1 py-2">Recommendation</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="h-[25mm] align-middle text-center">
                              <td className="border border-black px-1">{row.anomalyNumber}</td>
                              <td className="border border-black px-1">{row.damageClass}</td>
                              <td className="border border-black px-1">{row.component}</td>
                              <td className="border border-black px-2 py-2 text-left whitespace-pre-wrap">{row.comment}</td>
                              <td className="border border-black px-2 py-2 text-left whitespace-pre-wrap">{row.recommendation}</td>
                            </tr>
                          </tbody>
                        </table>
                        <div className="grid grid-cols-2">
                          {[["generalViewImage", "General View"], ["closeViewImage", "Close View"]].map(([field, label]) => (
                            <div key={field} className="flex min-h-[105mm] flex-col border-x border-b border-black">
                              <div className="flex flex-1 items-center justify-center p-2">
                                {row[field] ? <img src={row[field]} alt={`${label} of anomaly ${row.anomalyNumber}`} className="max-h-[100mm] w-full object-contain" /> : null}
                              </div>
                              <p className="border-t border-black px-2 py-2 text-center text-[10px] uppercase">{label} of Anomaly {row.anomalyNumber}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="relative mt-auto px-12 pb-5">
                      <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                      <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {13 + index} of {totalPages}</div>
                    </div>
                  </div>
                ))}
                {scanPlanRows.map((plan, index) => (
                  <div key={plan.id || `scan-plan-page-${index}`} className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                    {reportHeader}
                    <div className="relative flex-1 px-1 pt-2 pb-2">
                      <div className="mx-auto w-full max-w-[205mm]">
                        <table className="w-full table-fixed border-collapse text-[11px] leading-tight text-black">
                          <colgroup><col className="w-[20%]" /><col className="w-[15%]" /><col className="w-[65%]" /></colgroup>
                          <thead><tr><th colSpan={3} className="border-y-2 border-blue-900 px-2 py-1 text-center font-serif text-[14px] font-bold uppercase">Scan Plan</th></tr></thead>
                          <tbody>
                            {[["name", "Name"], ["geometry", "Geometry"], ["material", "Material"], ["dimensions", "Dimensions"], ["nominalWallThickness", "Nominal Wall Thickness"], ["coatingInsulation", "Coating/Insulation"], ["jacketMaterial", "Jacket Material"], ["jacketThickness", "Jacket Thickness"], ["wiremeshReinforcementBar", "Has Wiremesh/Reinforcement Bar"]].map(([field, label], rowIndex, fields) => (
                              <tr key={field} className="h-[8mm]">
                                <td className="border border-black px-1">{label}:</td>
                                <td className="border border-black px-1 text-center">{plan[field]}</td>
                                {rowIndex === 0 ? <td rowSpan={fields.length} className="border border-black p-2 align-top">{plan.photo ? <img src={plan.photo} alt={`Scan plan photo for ${plan.name || `plan ${index + 1}`}`} className="max-h-[150mm] w-full object-contain" /> : null}</td> : null}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div className="relative mt-auto px-12 pb-5">
                      <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                      <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {13 + anomalyReportPageCount + index} of {totalPages}</div>
                    </div>
                  </div>
                ))}
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-1 pt-2 pb-2">
                    <div className="mx-auto w-full max-w-[205mm]">
                      <table className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                        <colgroup><col className="w-[15%]" /><col className="w-[9%]" /><col className="w-[76%]" /></colgroup>
                        <thead><tr><th colSpan={3} className="border-2 border-black px-2 py-2 text-center text-[12px] font-bold uppercase">Scan Data</th></tr></thead>
                        <tbody>
                          {[["probe", "Probe"], ["probeFootprint", "Probe Footprint"], ["circumferentialFootprint", "Circumferential Footprint"], ["pulseDuration", "Pulse Duration"], ["maxPower", "Max. Power"], ["aScanStartTime", "A-scan Start Time"], ["aScanDuration", "A-scan Duration"], ["characteristicDecayTime", "Characteristic Decay Time"], ["jacketDelay", "Jacket Delay"], ["pecAutosetMainChannel", "PEC Autoset Main Channel"], ["acquisitionRate", "Acquisition Rate"], ["lineFilterFrequency", "Line Filter Frequency"], ["sizingAlgorithm", "Sizing Algorithm"]].map(([field, label], index, rows) => (
                            <tr key={field} className="h-[5.5mm]">
                              <td className="border border-black px-1">{label}:</td>
                              <td className="border border-black px-1">{reportData?.general?.scanData?.[field] || ""}</td>
                              {index === 0 ? <td rowSpan={rows.length} className="border border-black p-1 align-top">{reportData?.general?.scanDataPhoto ? <img src={reportData.general.scanDataPhoto} alt="PEC scan data plot" className="max-h-[72mm] w-full object-contain" /> : null}</td> : null}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="flex items-center justify-between border border-black bg-orange-500 px-1 py-1 text-[10px] font-bold"><span>Wall thickness values (mm)</span><span>Resolution: {reportData?.general?.scanData?.resolution || PEC_SCAN_DATA_DEFAULTS.resolution}</span></div>
                      <table className="w-full table-fixed border-collapse text-[6px] leading-tight text-black">
                        <colgroup>{Array.from({ length: 11 }, (_, index) => <col key={`scan-data-col-${index}`} className="w-[9.09%]" />)}</colgroup>
                        <thead>
                          <tr className="bg-[#dedcc5] text-center font-bold">
                            <th rowSpan={2} className="border border-black px-0.5 py-1">Scan Zone</th>
                            <th colSpan={2} className="border border-black px-0.5 py-1">Scan Area</th>
                            <th rowSpan={2} className="border border-black px-0.5 py-1">Nominal Thickness</th>
                            <th rowSpan={2} className="border border-black px-0.5 py-1">C.A</th>
                            <th colSpan={4} className="border border-black px-0.5 py-1">Minimum Thickness and Location</th>
                            <th rowSpan={2} className="border border-black px-0.5 py-1">Max. Thickness (mm)</th>
                            <th rowSpan={2} className="border border-black px-0.5 py-1">Average Thickness (mm)</th>
                          </tr>
                          <tr className="bg-[#dedcc5] text-center font-bold"><th className="border border-black px-0.5 py-1">Length</th><th className="border border-black px-0.5 py-1">H / Circ.</th><th className="border border-black px-0.5 py-1">Min THK</th><th className="border border-black px-0.5 py-1">Avg. THK</th><th className="border border-black px-0.5 py-1">Circ. Location</th><th className="border border-black px-0.5 py-1">Axial Location</th></tr>
                        </thead>
                        <tbody>
                          {(reportData?.general?.scanData?.measurements || PEC_SCAN_DATA_DEFAULTS.measurements).map((row) => <tr key={row.id} className="h-[9mm] text-center"><td className="border border-black px-0.5">{row.zone}</td><td className="border border-black px-0.5">{row.scanAreaLength}</td><td className="border border-black px-0.5">{row.scanAreaCircumference}</td><td className="border border-black px-0.5">{row.nominalThickness}</td><td className="border border-black px-0.5">{row.corrosionAllowance}</td><td className="border border-black px-0.5">{row.minThickness}</td><td className="border border-black px-0.5">{row.averageMinThickness}</td><td className="border border-black px-0.5">{row.circumferentialLocation}</td><td className="border border-black px-0.5">{row.axialLocation}</td><td className="border border-black px-0.5">{row.maxThickness}</td><td className="border border-black px-0.5">{row.averageThickness}</td></tr>)}
                          <tr><th colSpan={2} className="border border-black px-1 py-1 text-center">RESULT</th><td colSpan={9} className={`border border-black px-2 py-1 text-left font-bold ${String(reportData?.general?.scanData?.result || "Rejected").toLowerCase().includes("accept") ? "bg-green-600" : "bg-red-600"}`}>{reportData?.general?.scanData?.result || "Rejected"}</td></tr>
                        </tbody>
                      </table>
                      <div className="border border-black bg-orange-500 px-1 py-1 text-[9px] font-bold">Note:</div>
                      {[["limitation", "Limitation"], ["sizing", "Sizing"], ["indication", "Indication"]].map(([field, label], index) => <div key={field} className="grid grid-cols-[8%_1fr] border-x border-b border-black text-[8px]"><div className="border-r border-black px-2 py-1 text-center">{index + 1}:</div><div className="px-1 py-1"><strong>{label}:</strong> {reportData?.general?.scanData?.[field] || ""}</div></div>)}
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-4">
                    <div className="pt-2 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-1 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {scanDataPage} of {totalPages}</div>
                  </div>
                </div>
              </>
            ) : null}
          </React.Fragment>
        ))}

        {false && checklistPages.map((pageItems, pageIdx) => (
          <div
            key={`checklist-page-${pageIdx}`}
            className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden"
          >
            {reportHeader}

            <div className="relative flex-1 px-8 pt-10 pb-8">
              <div className="mx-auto max-w-[190mm]">
                <h2 className="pdf-keep-with-next text-center text-[18px] font-bold uppercase underline text-blue-900">
                  3. Inspection Findings
                </h2>

                <table className="mt-6 w-full text-[14px] border-collapse">
                  <thead>
                    <tr>
                      <th className="w-[7%] border border-black bg-blue-900 px-2 py-2 text-center font-bold text-white">
                        S/N
                      </th>
                      <th className="w-[31%] border border-black bg-blue-900 px-2 py-2 text-center font-bold text-white">
                        Component
                      </th>
                      <th className="w-[53%] border border-black bg-blue-900 px-2 py-2 text-center font-bold text-white">
                        Observations
                      </th>
                      <th className="w-[9%] border border-black bg-blue-900 px-2 py-2 text-center font-bold text-white">
                        Photos #
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((item, idx) => {
                      const globalIdx = pageIdx * 8 + idx;
                      const observationLines = String(item.anomaly || "")
                        .split(/\r?\n/)
                        .map((line) => line.trim())
                        .filter(Boolean);
                      const photoRefs = String(item.pageNo || "")
                        .split(/[\n,]+/)
                        .map((line) => line.trim())
                        .filter(Boolean);

                      return (
                        <tr
                          key={item.id || `checklist-row-${globalIdx}`}
                          className={idx % 2 === 0 ? "bg-white" : "bg-slate-50"}
                        >
                          <td className="align-top border border-black px-1 py-2 text-center text-[13px] font-bold">
                            {globalIdx + 1}
                          </td>
                          <td className="align-top border border-black px-2 py-2 text-[13px] font-bold leading-4">
                            {item.equipmentDescription || "Component"}
                          </td>
                          <td className="align-top border border-black px-2 py-2 text-[13px] leading-4 text-[#0a58b5]">
                            {(observationLines.length
                              ? observationLines
                              : ["No observation added."]
                            ).map((line, lineIdx) => (
                              <p
                                key={`obs-${globalIdx}-${lineIdx}`}
                                className={lineIdx ? "mt-1" : ""}
                              >
                                {line}
                              </p>
                            ))}
                          </td>
                          <td className="align-top border border-black px-1 py-2 text-center text-[13px] text-[#0a58b5]">
                            {(photoRefs.length ? photoRefs : ["-"]).map((ref, refIdx) => (
                              <p
                                key={`photo-${globalIdx}-${refIdx}`}
                                className={refIdx ? "mt-1" : ""}
                              >
                                {ref}
                              </p>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="relative mt-auto px-12 pb-8">
              <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                  ORIGINAL
                </p>
              </div>
              <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                Page {narrativePageCount + 12 + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount + pageIdx} of {totalPages}
              </div>
            </div>
          </div>
        ))}

        {false && pipeSupportPages.map((pageItems, pageIdx) => (
          <div
            key={`pipe-support-page-${pageIdx}`}
            className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden"
          >
            {reportHeader}

            <div className="relative flex-1 px-8 pt-10 pb-8">
              <div className="mx-auto max-w-[190mm]">
                <h2 className="text-[18px] font-bold uppercase text-blue-900">
                  4.0 UTM Readings
                </h2>

                <table className="pdf-avoid-break mt-4 w-full text-[13px] border-collapse">
                  <tbody>
                    <tr>
                      <td className="w-[23%] border border-black px-2 py-1 font-bold">Location</td>
                      <td className="w-[30%] border border-black px-2 py-1">
                        {reportData?.general?.platform || "N/A"}
                      </td>
                      <td className="w-[21%] border border-black px-2 py-1 font-bold">Date Inspected</td>
                      <td className="w-[26%] border border-black px-2 py-1">
                        {reportData?.general?.date || "N/A"}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-1 font-bold">UT Equipment</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.general?.utEquipment || "N/A"}
                      </td>
                      <td className="border border-black px-2 py-1 font-bold">Calibration Date</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.general?.calibrationDate || "N/A"}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-1 font-bold">Equipment Serial No.</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.general?.utSerial || "N/A"}
                      </td>
                      <td className="border border-black px-2 py-1 font-bold">Couplant Used</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.general?.couplant || "N/A"}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-1 font-bold">UT Probe: Dia/MHz/Type</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.general?.utProbe || "N/A"}
                      </td>
                      <td className="border border-black px-2 py-1 font-bold">Name of Inspectors</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.general?.inspectBy ||
                          reportData?.signoff?.inspector ||
                          reportData?.general?.inspectorName ||
                          "N/A"}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2 py-1 font-bold">Test Temperature</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.general?.testTemp || "N/A"}
                      </td>
                      <td className="border border-black px-2 py-1 font-bold">Inspector Qualification</td>
                      <td className="border border-black px-2 py-1">
                        {reportData?.signoff?.inspectorQualification || "N/A"}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="pdf-avoid-break mt-6 w-full text-[14px] border-collapse">
                  <thead>
                    <tr>
                      <th className="w-[11%] border border-black bg-blue-900 px-2 py-2 text-center text-[13px] font-bold text-white">
                        TML
                      </th>
                      <th className="w-[11%] border border-black bg-blue-900 px-2 py-2 text-center text-[13px] font-bold text-white">
                        UT Probe Position
                      </th>
                      <th className="w-[10%] border border-black bg-blue-900 px-2 py-2 text-center text-[13px] font-bold text-white">
                        Max Thickness (MM)
                      </th>
                      <th className="w-[10%] border border-black bg-blue-900 px-2 py-2 text-center text-[13px] font-bold text-white">
                        Min Thickness (MM)
                      </th>
                      <th className="w-[10%] border border-black bg-blue-900 px-2 py-2 text-center text-[13px] font-bold text-white">
                        Nominal Thickness (From Pipe Table)
                      </th>
                      <th className="w-[48%] border border-black bg-blue-900 px-2 py-2 text-center text-[13px] font-bold text-white">
                        Observation
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((item, idx) => {
                      const globalIdx = pageIdx * 18 + idx;
                      const observationLines = String(item.observation || "")
                        .split(/\r?\n/)
                        .map((line) => line.trim())
                        .filter(Boolean);

                      return (
                        <tr
                          key={item.id || `support-row-${globalIdx}`}
                          className={idx % 2 === 0 ? "bg-white" : "bg-slate-50"}
                        >
                          <td className="align-top border border-black px-1 py-2 text-center text-[10px] font-bold">
                            {item.tml || "N/A"}
                          </td>
                          <td className="align-top border border-black px-1 py-2 text-center text-[10px] font-bold">
                            {item.position || "-"}
                          </td>
                          <td className="align-top border border-black px-1 py-2 text-center text-[10px] font-bold">
                            {item.maxThickness || "-"}
                          </td>
                          <td className="align-top border border-black px-1 py-2 text-center text-[10px] font-bold">
                            {item.minThickness || "-"}
                          </td>
                          <td className="align-top border border-black px-1 py-2 text-center text-[10px] font-bold">
                            {item.nominalThickness || "-"}
                          </td>
                          <td className="align-top border border-black px-1 py-2 text-center text-[10px] font-bold">
                            {(observationLines.length ? observationLines : [" "]).map((line, lineIdx) => (
                              <p
                                key={`support-obs-${globalIdx}-${lineIdx}`}
                                className={lineIdx ? "mt-1" : ""}
                              >
                                {line}
                              </p>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="relative mt-auto px-12 pb-8">
              <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                  ORIGINAL
                </p>
              </div>
              <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                Page {narrativePageCount + checklistPageCount + 12 + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount + pageIdx} of {totalPages}
              </div>
            </div>
          </div>
        ))}

        {false && <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
          {reportHeader}

          <div className="relative flex-1 px-8 pt-8 pb-8">
            <div className="mx-auto flex h-full max-w-[190mm] flex-col">
              <h2 className="text-[18px] font-bold text-blue-900 uppercase underline text-black">
                5.0 Schematics of Anomaly
              </h2>

              <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-4">
                {reportData?.general?.diagramImage ? (
                  <div className="flex h-full flex-col">
                    <img
                      src={reportData.general.diagramImage}
                      alt="Schematic of anomaly"
                      className="h-full max-h-[160mm] w-full object-contain"
                    />
                    {String(reportData?.general?.diagramImageNote || "").trim() ? (
                      <div className="mt-4 border border-slate-300 px-4 py-3 text-[11px] leading-5 text-black">
                        {reportData.general.diagramImageNote}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="pdf-placeholder flex h-full min-h-[180mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                    Upload schematic anomaly photo in the form view
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="relative mt-auto px-12 pb-8">
            <div className="pt-6 border-t-2 border-slate-900/80 text-center">
              <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                ORIGINAL
              </p>
            </div>
            <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
              Page {schematicPage} of {totalPages}
            </div>
          </div>
        </div>}

        {false && Boolean(reportData?.general?.showSchematicNotes) &&
          schematicNotePages.map((noteChunk, pageIdx) => (
            <div
              key={`schematic-page-${pageIdx}`}
              className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden"
            >
              {reportHeader}

              <div className="relative flex-1 px-8 pt-8 pb-8">
                <div className="mx-auto flex h-full max-w-[190mm] flex-col">
                  <h2 className="text-[18px] font-bold text-blue-900 uppercase underline text-black">
                    5.0 Schematics of Anomaly Showing TMLs
                  </h2>

                  {pageIdx === 0 && (
                    <>
                      <div className="mt-6 px-8 text-center text-black">
                        <p className="text-[17px] font-semibold italic leading-6">
                          {reportData?.inspection?.schematicTitle ||
                            '2" x 3" Fuel Gas Line from 4" Fuel Gas Line to AGC'}
                        </p>
                        <p className="mt-1 text-[15px] font-semibold italic leading-6">
                          {reportData?.inspection?.schematicSubtitle ||
                            "Corrosion Details"}
                        </p>
                        <div className="mx-auto mt-3 h-[3px] w-36 border-t border-slate-300" />
                      </div>

                      <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-4">
                        {reportData?.general?.diagramImage ? (
                          <img
                            src={reportData.general.diagramImage}
                            alt="Schematic of anomaly"
                            className="h-full max-h-[100mm] w-full object-contain"
                          />
                        ) : (
                          <div className="pdf-placeholder flex h-full min-h-[120mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                            Upload schematic anomaly photo in the form view
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="pdf-avoid-break mt-6 border border-dashed border-slate-500 px-3 py-3 text-[#0a58b5]">
                    <p className="text-[13px] font-bold italic underline text-red-700">
                      Notes:
                    </p>
                    <div className="mt-2 space-y-1 text-[13px] leading-5">
                      {noteChunk
                        .split(/\r?\n/)
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((line, idx) => (
                          <p key={`schematic-note-${pageIdx}-${idx}`}>{line}</p>
                        ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative mt-auto px-12 pb-8">
                <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                  <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                    ORIGINAL
                  </p>
                </div>
                <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                  Page {schematicPage + pageIdx} of {totalPages}
                </div>
              </div>
            </div>
          ))}

        {false && <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
          {reportHeader}

          <div className="relative flex-1 px-8 pt-8 pb-8">
            <div className="mx-auto flex h-full max-w-[190mm] flex-col">
              <h2 className="text-center text-[18px] font-bold text-blue-900 uppercase underline text-black">
                7.0 Schematics of Inspected Equipment/Piping/Structure
              </h2>

              <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-5">
                {reportData?.general?.inspectedEquipmentImage ? (
                  <div className="flex h-full flex-col">
                    <img
                      src={reportData.general.inspectedEquipmentImage}
                      alt="Schematic of inspected equipment"
                      className="h-full max-h-[160mm] w-full object-contain"
                    />
                    {String(
                      reportData?.general?.inspectedEquipmentImageNote || "",
                    ).trim() ? (
                      <div className="mt-4 border border-slate-300 px-4 py-3 text-[11px] leading-5 text-black">
                        {reportData.general.inspectedEquipmentImageNote}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="pdf-placeholder flex h-full min-h-[180mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                    Upload inspected equipment/piping/structure schematic in the form view
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="relative mt-auto px-12 pb-8">
            <div className="pt-6 border-t-2 border-slate-900/80 text-center">
              <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                ORIGINAL
              </p>
            </div>
            <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
              Page {inspectedEquipmentPage} of {totalPages}
            </div>
          </div>
        </div>}

        {customSectionPages.map((sectionPage, idx) => {
          const sectionLines = sectionPage.pageContent
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);

          return (
            <div
              key={`custom-section-page-${sectionPage.sourceIndex}-${sectionPage.chunkIndex}`}
              className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden"
            >
              {reportHeader}

              <div className="relative flex-1 px-10 pt-10 pb-10">
                <div className="mx-auto flex h-full max-w-[185mm] flex-col">
                  <table className="w-full border-collapse border border-black">
                    <tbody>
                      {!sectionPage.chunkIndex && (
                        <tr>
                          <th className="border border-black bg-blue-900 px-4 py-3 text-center text-[18px] font-bold uppercase text-white">
                            {sectionPage.title || `Additional Section ${sectionPage.sourceIndex + 1}`}
                          </th>
                        </tr>
                      )}
                      <tr className="bg-slate-50">
                        <td className="px-4 py-4 align-top">
                          <div className="space-y-3 text-[14px] leading-7 text-black">
                            {(sectionLines.length ? sectionLines : ["N/A"]).map((line, lineIdx) => (
                              <p
                                key={`custom-section-line-${sectionPage.sourceIndex}-${sectionPage.chunkIndex}-${lineIdx}`}
                              >
                                {line}
                              </p>
                            ))}
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="relative mt-auto px-12 pb-8">
                <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                  <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                    ORIGINAL
                  </p>
                </div>
                <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                  Page {customStartPage + idx} of {totalPages}
                </div>
              </div>
            </div>
          );
        })}

        {photoChunks.map((pageItems, pageIdx) => (
          <div
            key={`photo-page-${pageIdx}`}
            className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden"
          >
            {reportHeader}

            <div className="relative flex-1 px-4 py-5">
              <div className="mx-auto grid h-full max-w-[196mm] grid-cols-2 grid-rows-2 gap-x-2.5 gap-y-3">
                {Array.from({ length: photosPerPage }, (_, idx) => {
                  const globalIdx = pageIdx * photosPerPage + idx;
                  const item = pageItems[idx];
                  const caption = item?.galleryNote || item?.galleryTitle || "";
                  return (
                    <div
                      key={item?.id || `photo-card-${globalIdx}`}
                      className="pdf-avoid-break flex min-h-0 flex-col border-2 border-black bg-white"
                    >
                      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-white p-1">
                        {item?.photo ? (
                          <img
                            src={item.photo}
                            alt={caption || `Photo ${globalIdx + 1}`}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="text-[10px] italic text-slate-400">Insert Photo</span>
                        )}
                      </div>
                      <div className="min-h-[7mm] border-t-2 border-black px-2 py-1 text-center text-[8px] font-bold uppercase leading-tight text-black">
                        <span className="text-orange-700">PHOTO {String(globalIdx + 1).padStart(2, "0")}:</span>{" "}
                        {caption || "[Caption / Description]"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="relative mt-auto px-12 pb-8">
              <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                  ORIGINAL
                </p>
              </div>
              <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                Page {photoPageStart + pageIdx} of {totalPages}
              </div>
            </div>
          </div>
        ))}

        <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[290mm] flex flex-col relative overflow-hidden">
          {reportHeader}

          <div className="relative flex-1 flex flex-col px-12 pt-10 gap-8">
            <div className="rounded-sm border border-slate-800 overflow-hidden">
              <table className="w-full border-collapse table-fixed">
                <thead>
                  <tr className="border-b border-slate-200 bg-blue-900 text-[13px] font-bold leading-tight uppercase text-white">
                    <th className="w-1/3 border-r border-slate-200 bg-slate-300 text-black p-2 text-left ">
                      Prepared By
                      <div className="mt-1 text-[13px] font-semibold normal-case text-navy-600">
                        Inspector
                      </div>
                    </th>
                    <th className="w-1/3 border-r border-slate-200 bg-blue-900 p-2 text-left text-white">
                      Reviewed by
                      <div className="mt-1 text-[13px] font-semibold normal-case text-navy-600">
                        Lead Inspector
                      </div>
                    </th>
                    <th className="w-1/3 bg-blue-900 p-2 text-left text-white">
                      Verified By
                      <div className="mt-1 text-[13px] font-semibold normal-case text-navy-600">
                        NDE Advisor
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="text-slate-800">
                  <tr className="bg-slate-50 text-[10px]">
                    <td className="h-[220px] border-r border-slate-200 p-3 align-bottom">
                      <div className="flex h-full flex-col justify-end">
                        {reportData.signoff.inspectorSignature ? (
                          <img
                            src={reportData.signoff.inspectorSignature}
                            alt="Prepared by signature"
                            className="mb-2 h-14 w-auto object-contain"
                          />
                        ) : null}
                        <div className="mb-2 h-6 border-b border-slate-400" />
                        <div className="text-[9px] font-semibold uppercase text-black">
                          {reportData.signoff.inspector ||
                            reportData.general?.inspectorName ||
                            "Inspector"}
                        </div>
                        <div className="mt-1 text-[9px] text-slate-700">
                          {reportData.signoff.inspectorQualification || " "}
                        </div>
                      </div>
                    </td>
                    <td className="h-[220px] border-r border-slate-200 p-3 align-bottom">
                      <div className="flex h-full flex-col justify-end">
                        {reportData.signoff.reviewerSignature ? (
                          <img
                            src={reportData.signoff.reviewerSignature}
                            alt="Lead inspector signature"
                            className="mb-2 h-14 w-auto object-contain"
                          />
                        ) : null}
                        <div className="mb-2 h-6 border-b border-slate-400" />
                        <div className="text-[9px] font-semibold uppercase text-black">
                          {reportData.signoff.reviewer ||
                            reportData.general?.assignedSupervisorName ||
                            reportData.general?.supervisorName ||
                            reportData?.assignedSupervisorName ||
                            reportData?.supervisorName ||
                            "Lead Inspector"}
                        </div>
                        <div className="mt-1 text-[9px] text-slate-700">
                          {reportData.signoff.reviewerQualification || " "}
                        </div>
                      </div>
                    </td>
                    <td className="h-[220px] p-3 align-bottom">
                      <div className="flex h-full flex-col justify-end">
                        {reportData.signoff.managerSignature ? (
                          <img
                            src={reportData.signoff.managerSignature}
                            alt="NDE advisor signature"
                            className="mb-2 h-14 w-auto object-contain"
                          />
                        ) : null}
                        <div className="mb-2 h-6 border-b border-slate-400" />
                        <div className="text-[9px] font-semibold uppercase text-black">
                          {reportData.signoff.manager ||
                            reportData.general?.managerName ||
                            "NDT Advisor"}
                        </div>
                        <div className="mt-1 text-[9px] text-slate-700">
                          {reportData.signoff.managerQualification || " "}
                        </div>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="relative mt-auto px-12 pb-8">
            <div className="border-t-2 border-slate-900/80 pt-6 text-center">
              <p className="text-[10px] font-black tracking-[0.4em] text-red-600">
                Original Document
              </p>
            </div>
            <div className="pt-4 text-right text-[10px] font-bold uppercase tracking-widest text-black">
              Page {signaturePage} of {totalPages}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export const UTWebView = PecWebView;
export const VisualWebView = PecWebView;

const SectionBlock = ({ title, value }) => (
  <div className="bg-slate-50 border border-slate-200 rounded-sm p-4 split-block">
    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">
      {title}
    </p>
    <p className="text-xs text-slate-800 whitespace-pre-wrap">
      {value || "N/A"}
    </p>
  </div>
);

const ReportRow = ({ label, value }) => (
  <div className="flex justify-between border-b border-slate-100 pb-1">
    <span className="font-black text-slate-400 uppercase text-[9px]">
      {label}
    </span>
    <span className="font-bold text-right uppercase">{value || "N/A"}</span>
  </div>
);

const SignatureBlock = ({ label, name }) => (
  <div className="space-y-4">
    <p className="text-[9px] font-black uppercase text-slate-400">{label}</p>
    <div className="border-b-2 border-slate-950 pb-1 font-serif italic text-lg text-black">
      {name || " "}
    </div>
  </div>
);

export default PecReport;
