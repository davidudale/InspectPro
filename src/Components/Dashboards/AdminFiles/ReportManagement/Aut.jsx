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
const AUT_TOC_ENTRIES = [
  "1. Cover Sheet",
  "2. Anomaly Damage Class Description",
  "3. Executive Summary",
  "4. Summary",
  "5. General Information",
  "6. P&ID",
  "7. General Drawing",
  "8. AUT Scan Summary",
  "9. AUT Scan Summary - Scan Details (Per Zone)",
  "10. UTM Summary - UTM Express Summary",
  "11. FVI Inspection Findings - Anomaly Summary & Description",
  "12. FVI Inspection Findings - Anomaly Report",
  "13. AUT Scan Plan View",
  "14. FVI Inspection Findings - Checklist",
  "15. General Drawing Plan",
  "16. UTM Grid Plan View",
  "17. Scan Image",
  "18. UTM Grid Test Report",
  "19. UTM Summary",
  "20. Scan Plan",
  "21. Ultrasonic Test Report",
  "22. General Photos",
];
const UTM_GRID_TEST_REPORT_DEFAULTS = {
  descriptionSection: "Example NOZZEL L2 TO SHELL UTM GRID",
  metadata: {
    locationNozzle: "",
    ndeTechnique: "UTM",
    equipment: "",
    calibrationDueDate: "",
    serialNumber: "",
    corrosionAllowance: "3 mm",
    dateOfUtm: "",
    referenceStandard: "5mm, 10mm & 20mm Check",
    material: "Carbon Steel",
    probe: "Dual Element (Straight Beam)",
    couplant: "Grease",
    calibrationBlock: "",
    scanningLevel: "",
    amplitudeLinearityCheck: "N/A",
    screenHeightLinearityCheck: "N/A",
    techniqueType: "Longitudinal Wave",
    velocity: "",
  },
  rows: Array.from({ length: 14 }, (_, index) => ({
    locationSerialNumber: String(index + 1),
    description: "",
    nominalThickness: "",
    ...Object.fromEntries("ABCDEFGH".split("").map((letter) => [letter, ""])),
    comments: "",
  })),
  remarks: "",
};
const normalizeUtmGridTestReport = (report) => ({
  descriptionSection: String(
    report?.descriptionSection ?? UTM_GRID_TEST_REPORT_DEFAULTS.descriptionSection,
  ),
  metadata: {
    ...UTM_GRID_TEST_REPORT_DEFAULTS.metadata,
    ...Object.fromEntries(
      Object.keys(UTM_GRID_TEST_REPORT_DEFAULTS.metadata).map((field) => [
        field,
        String(report?.metadata?.[field] ?? UTM_GRID_TEST_REPORT_DEFAULTS.metadata[field]),
      ]),
    ),
  },
  rows:
    Array.isArray(report?.rows) && report.rows.length
      ? report.rows.map((row, index) => ({
          locationSerialNumber: String(row?.locationSerialNumber ?? index + 1),
          description: String(row?.description ?? ""),
          nominalThickness: String(row?.nominalThickness ?? ""),
          ...Object.fromEntries(
            "ABCDEFGH".split("").map((letter) => [letter, String(row?.[letter] ?? "")]),
          ),
          comments: String(row?.comments ?? ""),
        }))
      : UTM_GRID_TEST_REPORT_DEFAULTS.rows.map((row) => ({ ...row })),
  remarks: String(report?.remarks ?? ""),
});
const normalizeUtmGridTestReports = (reports) =>
  Array.isArray(reports)
    ? reports.map((report) => normalizeUtmGridTestReport(report))
    : [normalizeUtmGridTestReport(reports)];
const FVI_ANOMALY_REPORT_DEFAULTS = {
  equipmentNumber: "",
  rows: [1, 2].map((number) => ({
    anomaly: `${number}.0`,
    damage: "",
    location: "",
    commentDescription: "",
    recommendation: "",
    generalViewImage: "",
    closeViewImage: "",
  })),
};
const normalizeFviAnomalyReport = (report) => ({
  equipmentNumber: String(report?.equipmentNumber ?? ""),
  rows:
    Array.isArray(report?.rows) && report.rows.length
      ? report.rows.map((row, index) => ({
          anomaly: String(row?.anomaly ?? `${index + 1}.0`),
          damage: String(row?.damage ?? ""),
          location: String(row?.location ?? ""),
          commentDescription: String(row?.commentDescription ?? ""),
          recommendation: String(row?.recommendation ?? ""),
          generalViewImage: String(row?.generalViewImage ?? ""),
          closeViewImage: String(row?.closeViewImage ?? ""),
        }))
      : FVI_ANOMALY_REPORT_DEFAULTS.rows.map((row) => ({ ...row })),
});
const FVI_CHECKLIST_ITEM_DEFAULTS = [
  ["EXTERNAL SURFACE", "Body or Shell and Transition Cone"],
  ["EXTERNAL SURFACE", "Head / Dish End"],
  ["EXTERNAL SURFACE", "Skirt / Support / Support Legs"],
  ["EXTERNAL SURFACE", "Small Piping Connections Including Gussets"],
  ["EXTERNAL SURFACE", "Platform, Ladder or Other Attachments Welds to Vessel"],
  ["EXTERNAL SURFACE", "Lifting Lugs / Trunnions"],
  ["EXTERNAL SURFACE", "Insulation Support / Vacuum Rings"],
  ["EXTERNAL SURFACE", "Nozzles and Manways Including Reinforcement Pads"],
  ["EXTERNAL SURFACE", "Insulation / Weatherproofing / Insulation Type"],
  ["EXTERNAL SURFACE", "Leak, If Any"],
  ["AUXILIARY COMPONENTS", "Platforms and Handrails"],
  ["AUXILIARY COMPONENTS", "Ladders"],
  ["AUXILIARY COMPONENTS", "Stairways"],
  ["AUXILIARY COMPONENTS", "Pipe Supports, Guides and Braces"],
  ["AUXILIARY COMPONENTS", "Flanges and Associated Hardware"],
  ["AUXILIARY COMPONENTS", "Name Plates"],
  ["AUXILIARY COMPONENTS", "Foundation and Foundation Bolts"],
  ["AUXILIARY COMPONENTS", "Fireproofing / Insulation"],
  ["AUXILIARY COMPONENTS", "Guy Wires"],
  ["AUXILIARY COMPONENTS", "Safety Valve and Associated Piping"],
  ["INSTRUMENTATION AND ASSOCIATED HARDWARE", "Level Gauges"],
  ["INSTRUMENTATION AND ASSOCIATED HARDWARE", "Pressure Indicating Gauges / Instruments"],
  ["INSTRUMENTATION AND ASSOCIATED HARDWARE", "Thermowells and Temperature Indicating Instruments"],
].map(([section, description], index) => ({
  itemNumber: String(index + 1),
  section,
  description,
  ok: "",
  anomaly: "",
  anomalyNumber: "",
}));
const FVI_CHECKLIST_DEFAULTS = {
  vesselEquipmentNumber: "",
  rows: FVI_CHECKLIST_ITEM_DEFAULTS,
};
const normalizeFviChecklist = (checklist) => ({
  vesselEquipmentNumber: String(checklist?.vesselEquipmentNumber ?? ""),
  rows:
    Array.isArray(checklist?.rows) && checklist.rows.length
      ? checklist.rows.map((row, index) => ({
          ...FVI_CHECKLIST_ITEM_DEFAULTS[index],
          ...row,
          itemNumber: String(row?.itemNumber ?? index + 1),
          section: String(row?.section ?? ""),
          description: String(row?.description ?? ""),
          ok: String(row?.ok ?? ""),
          anomaly: String(row?.anomaly ?? ""),
          anomalyNumber: String(row?.anomalyNumber ?? ""),
        }))
      : FVI_CHECKLIST_ITEM_DEFAULTS.map((row) => ({ ...row })),
});
const SCAN_IMAGE_ROW_DEFAULTS = {
  id: "scan-image-1",
  zoneName: "",
  waveformCapture: "",
  areaImage: "",
  limitationComment: "",
};
const normalizeScanImages = (rows, legacy = {}) =>
  Array.isArray(rows) && rows.length
    ? rows.map((row, index) => ({
        ...SCAN_IMAGE_ROW_DEFAULTS,
        ...row,
        id: String(row?.id || `scan-image-${index + 1}`),
        zoneName: String(row?.zoneName || ""),
        waveformCapture: String(row?.waveformCapture || ""),
        areaImage: String(row?.areaImage || ""),
        limitationComment: String(row?.limitationComment || ""),
      }))
    : [{
        ...SCAN_IMAGE_ROW_DEFAULTS,
        zoneName: String(legacy?.scanImageZoneName || ""),
        waveformCapture: String(legacy?.scanImageWaveformCapture || ""),
        areaImage: String(legacy?.scanImageAreaImage || ""),
        limitationComment: String(legacy?.scanImageLimitationComment || ""),
      }];
const FVI_FINDING_FIELDS = [
  ["damageClass", "Damage Class"],
  ["bodyCondition", "Body Condition"],
  ["bodyAnomalyCount", "No. of Anomaly in Body"],
  ["pittingCondition", "Pitting Condition"],
  ["pittingLocations", "No. of Pitting Locations"],
  ["flangesCondition", "Flanges Condition"],
  ["fastenersCondition", "Fasteners Condition"],
  ["valvesCondition", "Valves Condition"],
  ["corrosionUnderSupport", "Corrosion Under Support (CUS)"],
  ["cusAnomalies", "No. of CUS (Have Anomalies)"],
  ["coatingBreakdown", "Extent of Coating Breakdown"],
  ["externalProtectionCondition", "External Protection Condition"],
  ["externalProtectionAnomalies", "No. of Ext. Protection (Anomalies)"],
  ["supportCondition", "Support Condition"],
  ["serviceCondition", "Service Condition"],
  ["pipeCondition", "Pipe Condition"],
  ["pipeAnomalies", "No. of Pipes (Have Anomalies)"],
  ["gaugeCondition", "Gauge Condition"],
  ["gaugeAnomalies", "No. of Gauges (Have Anomalies)"],
  ["dishCondition", "Dish Condition"],
  ["dishAnomalies", "No. of Dishes (Have Anomalies)"],
  ["topDishCondition", "Top Dish Condition"],
  ["topDishAnomalies", "No. of Top Dishes (Have Anomalies)"],
  ["bottomDishCondition", "Bottom Dish Condition"],
  ["bottomDishAnomalies", "No. of Bottom Dishes (Anomalies)"],
  ["nozzleCondition", "Nozzle Condition"],
  ["nozzleAnomalies", "No. of Nozzles (Have Anomalies)"],
  ["namePlateCondition", "Name Plate Condition"],
  ["namePlateAnomalies", "No. of Name Plates (Have Anomalies)"],
  ["skirtCondition", "Skirt Condition"],
  ["skirtAnomalies", "No. of Skirts (Have Anomalies)"],
  ["structureCondition", "Structure Condition"],
  ["structureAnomalies", "No. of Structures (Have Anomalies)"],
  ["insulationCondition", "Insulation Condition"],
  ["insulationAnomalies", "No. of Insulation (Have Anomalies)"],
  ["otherCondition", "Other (If Any)"],
  ["otherDescription", "Description"],
];
const FVI_FINDING_DEFAULTS = {
  serialNumber: "",
  vesselEquipmentNumber: "",
  ...Object.fromEntries(FVI_FINDING_FIELDS.map(([field]) => [field, ""])),
};
const normalizeFviFindings = (findings) =>
  Array.isArray(findings) && findings.length
    ? findings.map((finding) => ({
        ...FVI_FINDING_DEFAULTS,
        ...Object.fromEntries(
          Object.keys(FVI_FINDING_DEFAULTS).map((field) => [
            field,
            String(finding?.[field] ?? ""),
          ]),
        ),
      }))
    : [{ ...FVI_FINDING_DEFAULTS }];
const PEC_ANOMALY_GUIDE_DEFAULTS = {
  rows: [
    { damageClass: "Class 0", classification: "" },
  ],
  note: "If a certified inspector indicates ‘severe’ corrosion, the finding should never be less than class 4 without FFS or reassessment.\nThe classification of damage to fasteners on four-bolt flanges is automatically increased by 1 class.\nEvidence of leakage, even if not active when inspected, automatically creates a class 5 finding at best.",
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
const AUT_SCAN_SUMMARY_DEFAULTS = [{
  zoneName: "",
  scanLocation: "",
  minimumThickness: "",
}];
const normalizeAutScanSummaryRows = (rows) =>
  Array.isArray(rows) && rows.length
    ? rows.map((row) => ({
        zoneName: String(row?.zoneName || ""),
        scanLocation: String(row?.scanLocation || ""),
        minimumThickness: String(row?.minimumThickness || ""),
      }))
    : AUT_SCAN_SUMMARY_DEFAULTS.map((row) => ({ ...row }));
const AUT_SCAN_DETAILS_DEFAULTS = Array.from({ length: 8 }, (_, index) => ({
  zoneNumber: `Scan ${index + 1}`,
  axialLength: "",
  circumferentialLength: "",
  nominalThickness: "",
  corrosionAllowance: "",
  minimumThickness: "",
  wallLoss: "",
  axialLocation: "",
  circumferentialLocation: "",
}));
const normalizeAutScanDetailsRows = (rows) =>
  Array.isArray(rows) && rows.length
    ? rows.map((row, index) => ({
        ...AUT_SCAN_DETAILS_DEFAULTS[0],
        ...row,
        zoneNumber: String(row?.zoneNumber || `Scan ${index + 1}`),
      }))
    : AUT_SCAN_DETAILS_DEFAULTS.map((row) => ({ ...row }));
const UTM_EXPRESS_SUMMARY_DEFAULTS = {
  description: "Example NOZZEL L2 TO SHELL UTM GRID",
  rows: Array.from({ length: 7 }, (_, index) => ({
    tmlNumber: String(index + 1),
    description: "",
    nominalThickness: "",
    minimumThickness: "",
    maximumThickness: "",
    wallLoss: "",
    wallLossPercent: "",
  })),
};
const normalizeUtmExpressSummary = (summary) => ({
  description: String(summary?.description ?? UTM_EXPRESS_SUMMARY_DEFAULTS.description),
  rows:
    Array.isArray(summary?.rows) && summary.rows.length
      ? summary.rows.map((row, index) => ({
          tmlNumber: String(row?.tmlNumber ?? index + 1),
          description: String(row?.description || ""),
          nominalThickness: String(row?.nominalThickness || ""),
          minimumThickness: String(row?.minimumThickness || ""),
          maximumThickness: String(row?.maximumThickness || ""),
          wallLoss: String(row?.wallLoss || ""),
          wallLossPercent: String(row?.wallLossPercent || ""),
        }))
      : UTM_EXPRESS_SUMMARY_DEFAULTS.rows.map((row) => ({ ...row })),
});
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
    inspectionDate: "",
    cableLength: "",
    calibrationDate: "",
    calibrationDueDate: "",
  },
  systemSettings: {
    channel: "",
    prf: "",
    eht: "",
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
  objectInformation: {
    acceptanceCode: "",
    testedWelds: "",
    yearOfManufacture: "",
    manufacturingCode: "",
    nominalThickness: "",
    couplantUsed: "",
    material: "",
    calibrationBlock: "",
    equivalentSizeOD: "",
  },
  note: "It should be noted that PEC is primarily a screening technique. The PEC percentage is not, by itself, a substitute for a direct UT thickness measurement, and the actual remaining wall thickness, depth, length, and morphology of the suspected metal loss should be established using an appropriate follow-up examination. The indications provided should be considered reportable and requires confirmatory UT examination before the component can be assessed as acceptable. PEC alone should not be used to determine the final fitness for service or remaining life of the component inspected.",
};
const PEC_GENERAL_INFORMATION_GROUPS = [
  {
    title: "Object Information",
    key: "objectInformation",
    fields: [
      ["acceptanceCode", "Acceptance Code"],
      ["testedWelds", "Tested Welds"],
      ["yearOfManufacture", "Year of Manufacture"],
      ["manufacturingCode", "Manufacturing Code"],
      ["nominalThickness", "Nominal Thickness (mm)"],
      ["couplantUsed", "Couplant Used"],
      ["material", "Material"],
      ["calibrationBlock", "Calibration Block"],
      ["equivalentSizeOD", "Equivalent Size OD (in)"],
    ],
  },
  {
    title: "AUT Equipment Details",
    key: "equipmentDetails",
    fields: [
      ["manufacturer", "Equipment Name / Brand"],
      ["serialNumber", "Serial Number"],
      ["probeType", "Inspection Probe(s)"],
      ["probeSerialNumber", "Probe Serial Number"],
      ["inspectionDate", "Date of Inspection"],
      ["calibrationDueDate", "Calibration Due Date"],
    ],
  },
  {
    title: "System Settings",
    key: "systemSettings",
    fields: [
      ["prf", "PRF (kHz)"],
      ["eht", "EHT (Volt)"],
      ["gain", "Gain (dB)"],
      ["averagingSample", "Averaging Samples"],
      ["pulseWidth", "Pulse Width (ns)"],
      ["digitizationRate", "Digitization Rate (MHz)"],
      ["lowPassFilter", "Low Pass Filter (MHz)"],
      ["highPassFilter", "High Pass Filter (MHz)"],
      ["dataAcquisitionMode", "Collection Mode"],
      ["scanMode", "Scan Mode"],
      ["probeAngle", "Probe Angle(s)"],
      ["adDelay", "A/D Delay (us)"],
      ["adWidth", "A/D Width (us)"],
    ],
  },
];
const getAutObjectInformation = (general = {}) => ({
  ...PEC_GENERAL_INFORMATION_DEFAULTS.objectInformation,
  ...(general.objectInformation || {}),
  acceptanceCode:
    general.objectInformation?.acceptanceCode ??
    general.inspectionResult?.acceptanceCode ??
    "",
  yearOfManufacture:
    general.objectInformation?.yearOfManufacture ??
    general.componentDetails?.manufacturedDate ??
    "",
  material:
    general.objectInformation?.material ?? general.componentDetails?.material ?? "",
  equivalentSizeOD:
    general.objectInformation?.equivalentSizeOD ??
    general.componentDetails?.outerDiameter ??
    "",
  couplantUsed:
    general.objectInformation?.couplantUsed ?? general.couplant ?? "",
});
const UT_OFFLINE_UPLOAD_SCOPE = "ut-report";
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

const createGeneralPhoto = () => ({
  id: `general-photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  photo: "",
  caption: "",
});
const normalizeGeneralPhotos = (photos) =>
  Array.isArray(photos)
    ? photos.map((item, index) => ({
        id: String(item?.id || `general-photo-${index + 1}`),
        photo: String(item?.photo || item?.url || ""),
        caption: String(item?.caption || item?.note || ""),
      }))
    : [];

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

const Aut = ({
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
      generalDrawingImage: "",
      generalDrawingImageNote: "",
      generalDrawingPlanImage: "",
      autScanPlanViewImage: "",
      utmGridPlanImage: "",
      scanImages: [{ ...SCAN_IMAGE_ROW_DEFAULTS }],
      utmGridTestReport: [UTM_GRID_TEST_REPORT_DEFAULTS],
      generalPhotos: [],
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
      autScanSummary: AUT_SCAN_SUMMARY_DEFAULTS,
      autScanDetails: AUT_SCAN_DETAILS_DEFAULTS,
      fviFindings: [{ ...FVI_FINDING_DEFAULTS }],
      fviAnomalyReport: FVI_ANOMALY_REPORT_DEFAULTS,
      fviChecklist: FVI_CHECKLIST_DEFAULTS,
      pipingChecklist: PEC_PIPING_CHECKLIST_DEFAULTS,
      anomalyReport: PEC_ANOMALY_REPORT_DEFAULTS,
      scanPlans: PEC_SCAN_PLAN_DEFAULTS,
      scanData: PEC_SCAN_DATA_DEFAULTS,
      scanDataPhoto: "",
      inspectedEquipmentImage: "",
      inspectedEquipmentImageNote: "",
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
    utmExpressSummary: UTM_EXPRESS_SUMMARY_DEFAULTS,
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
        autScanSummary: normalizeAutScanSummaryRows(
          reportDataProp.general?.autScanSummary || prev.general?.autScanSummary,
        ),
        autScanDetails: normalizeAutScanDetailsRows(
          reportDataProp.general?.autScanDetails || prev.general?.autScanDetails,
        ),
        fviFindings: normalizeFviFindings(
          reportDataProp.general?.fviFindings || prev.general?.fviFindings,
        ),
        fviAnomalyReport: normalizeFviAnomalyReport(
          reportDataProp.general?.fviAnomalyReport || prev.general?.fviAnomalyReport,
        ),
        fviChecklist: normalizeFviChecklist(
          reportDataProp.general?.fviChecklist || prev.general?.fviChecklist,
        ),
        scanImages: normalizeScanImages(
          reportDataProp.general?.scanImages,
          reportDataProp.general || prev.general,
        ),
        generalPhotos: normalizeGeneralPhotos(
          reportDataProp.general?.generalPhotos ?? prev.general?.generalPhotos,
        ),
        utmGridTestReport: normalizeUtmGridTestReports(
          reportDataProp.general?.utmGridTestReport || prev.general?.utmGridTestReport,
        ),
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
          inspectionDate:
            reportDataProp.general?.equipmentDetails?.inspectionDate ||
            reportDataProp.general?.inspectionResult?.startDate ||
            prev.general?.equipmentDetails?.inspectionDate ||
            prev.general?.inspectionResult?.startDate ||
            "",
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
        objectInformation: getAutObjectInformation({
          ...prev.general,
          ...(reportDataProp.general || {}),
          objectInformation: {
            ...prev.general?.objectInformation,
            ...(reportDataProp.general?.objectInformation || {}),
          },
          componentDetails: {
            ...prev.general?.componentDetails,
            ...(reportDataProp.general?.componentDetails || {}),
          },
          inspectionResult: {
            ...prev.general?.inspectionResult,
            ...(reportDataProp.general?.inspectionResult || {}),
          },
        }),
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
      utmExpressSummary: normalizeUtmExpressSummary(
        reportDataProp.utmExpressSummary || prev.utmExpressSummary,
      ),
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
              equipmentDetails: {
                ...PEC_GENERAL_INFORMATION_DEFAULTS.equipmentDetails,
                ...(existingData.general?.equipmentDetails || {}),
                inspectionDate:
                  existingData.general?.equipmentDetails?.inspectionDate ||
                  existingData.general?.inspectionResult?.startDate ||
                  "",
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
              objectInformation: getAutObjectInformation(existingData.general || {}),
              autScanSummary: normalizeAutScanSummaryRows(
                existingData.general?.autScanSummary,
              ),
              autScanDetails: normalizeAutScanDetailsRows(
                existingData.general?.autScanDetails,
              ),
              fviFindings: normalizeFviFindings(
                existingData.general?.fviFindings,
              ),
              fviAnomalyReport: normalizeFviAnomalyReport(
                existingData.general?.fviAnomalyReport,
              ),
              fviChecklist: normalizeFviChecklist(
                existingData.general?.fviChecklist,
              ),
              scanImages: normalizeScanImages(
                existingData.general?.scanImages,
                existingData.general,
              ),
              generalPhotos: normalizeGeneralPhotos(existingData.general?.generalPhotos),
              utmGridTestReport: normalizeUtmGridTestReports(
                existingData.general?.utmGridTestReport,
              ),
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
            utmExpressSummary: normalizeUtmExpressSummary(
              existingData.utmExpressSummary,
            ),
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

  const updateAutScanSummaryRow = (rowIndex, field, value) => {
    setReportData((prev) => {
      const rows = normalizeAutScanSummaryRows(prev.general?.autScanSummary);
      return {
        ...prev,
        general: {
          ...prev.general,
          autScanSummary: rows.map((row, index) =>
            index === rowIndex ? { ...row, [field]: value } : row,
          ),
        },
      };
    });
  };

  const addAutScanSummaryRow = () => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        autScanSummary: [
          ...normalizeAutScanSummaryRows(prev.general?.autScanSummary),
          { ...AUT_SCAN_SUMMARY_DEFAULTS[0] },
        ],
      },
    }));
  };

  const removeAutScanSummaryRow = (rowIndex) => {
    setReportData((prev) => {
      const rows = normalizeAutScanSummaryRows(prev.general?.autScanSummary);
      if (rows.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          autScanSummary: rows.filter((_, index) => index !== rowIndex),
        },
      };
    });
  };

  const updateAutScanDetailsRow = (rowIndex, field, value) => {
    setReportData((prev) => {
      const rows = normalizeAutScanDetailsRows(prev.general?.autScanDetails);
      return {
        ...prev,
        general: {
          ...prev.general,
          autScanDetails: rows.map((row, index) =>
            index === rowIndex ? { ...row, [field]: value } : row,
          ),
        },
      };
    });
  };

  const addAutScanDetailsRow = () => {
    setReportData((prev) => {
      const rows = normalizeAutScanDetailsRows(prev.general?.autScanDetails);
      return {
        ...prev,
        general: {
          ...prev.general,
          autScanDetails: [
            ...rows,
            {
              ...AUT_SCAN_DETAILS_DEFAULTS[0],
              zoneNumber: `Scan ${rows.length + 1}`,
            },
          ],
        },
      };
    });
  };

  const removeAutScanDetailsRow = (rowIndex) => {
    setReportData((prev) => {
      const rows = normalizeAutScanDetailsRows(prev.general?.autScanDetails);
      if (rows.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          autScanDetails: rows.filter((_, index) => index !== rowIndex),
        },
      };
    });
  };

  const updateFviFinding = (rowIndex, field, value) => {
    setReportData((prev) => {
      const findings = normalizeFviFindings(prev.general?.fviFindings);
      return {
        ...prev,
        general: {
          ...prev.general,
          fviFindings: findings.map((finding, index) =>
            index === rowIndex ? { ...finding, [field]: value } : finding,
          ),
        },
      };
    });
  };

  const addFviFinding = () =>
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        fviFindings: [
          ...normalizeFviFindings(prev.general?.fviFindings),
          { ...FVI_FINDING_DEFAULTS },
        ],
      },
    }));

  const removeFviFinding = (rowIndex) =>
    setReportData((prev) => {
      const findings = normalizeFviFindings(prev.general?.fviFindings);
      if (findings.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          fviFindings: findings.filter((_, index) => index !== rowIndex),
        },
      };
    });

  const updateFviChecklist = (field, value) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        fviChecklist: {
          ...normalizeFviChecklist(prev.general?.fviChecklist),
          [field]: value,
        },
      },
    }));
  };

  const updateFviChecklistRow = (rowIndex, field, value) => {
    setReportData((prev) => {
      const checklist = normalizeFviChecklist(prev.general?.fviChecklist);
      return {
        ...prev,
        general: {
          ...prev.general,
          fviChecklist: {
            ...checklist,
            rows: checklist.rows.map((row, index) =>
              index === rowIndex ? { ...row, [field]: value } : row,
            ),
          },
        },
      };
    });
  };

  const updateFviAnomalyReport = (field, value) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        fviAnomalyReport: {
          ...normalizeFviAnomalyReport(prev.general?.fviAnomalyReport),
          [field]: value,
        },
      },
    }));
  };

  const updateFviAnomalyReportRow = (rowIndex, field, value) => {
    setReportData((prev) => {
      const anomalyReport = normalizeFviAnomalyReport(
        prev.general?.fviAnomalyReport,
      );
      return {
        ...prev,
        general: {
          ...prev.general,
          fviAnomalyReport: {
            ...anomalyReport,
            rows: anomalyReport.rows.map((row, index) =>
              index === rowIndex ? { ...row, [field]: value } : row,
            ),
          },
        },
      };
    });
  };

  const addFviAnomalyReportRow = () =>
    setReportData((prev) => {
      const anomalyReport = normalizeFviAnomalyReport(
        prev.general?.fviAnomalyReport,
      );
      return {
        ...prev,
        general: {
          ...prev.general,
          fviAnomalyReport: {
            ...anomalyReport,
            rows: [
              ...anomalyReport.rows,
              {
                anomaly: `${anomalyReport.rows.length + 1}.0`,
                damage: "",
                location: "",
                commentDescription: "",
                recommendation: "",
                generalViewImage: "",
                closeViewImage: "",
              },
            ],
          },
        },
      };
    });

  const removeFviAnomalyReportRow = (rowIndex) =>
    setReportData((prev) => {
      const anomalyReport = normalizeFviAnomalyReport(
        prev.general?.fviAnomalyReport,
      );
      if (anomalyReport.rows.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          fviAnomalyReport: {
            ...anomalyReport,
            rows: anomalyReport.rows.filter((_, index) => index !== rowIndex),
          },
        },
      };
    });

  const handleFviAnomalyImageUpload = async (rowIndex, field, file) => {
    const label = field === "generalViewImage" ? "FVI general view" : "FVI close view";
    try {
      const url = await uploadImageToCloudinary(file, label);
      updateFviAnomalyReportRow(rowIndex, field, url);
      toast.success(`${label} uploaded.`);
    } catch (error) {
      toast.error(getToastErrorMessage(error, `Unable to upload ${label.toLowerCase()}.`));
    }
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

  const updateScanImageRow = (rowId, field, value) => {
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        scanImages: normalizeScanImages(prev.general?.scanImages, prev.general).map((row) =>
          row.id === rowId ? { ...row, [field]: value } : row,
        ),
      },
    }));
  };

  const addScanImageRow = () =>
    setReportData((prev) => {
      const rows = normalizeScanImages(prev.general?.scanImages, prev.general);
      return {
        ...prev,
        general: {
          ...prev.general,
          scanImages: [
            ...rows,
            { ...SCAN_IMAGE_ROW_DEFAULTS, id: `scan-image-${Date.now()}-${rows.length + 1}` },
          ],
        },
      };
    });

  const removeScanImageRow = (rowId) =>
    setReportData((prev) => {
      const rows = normalizeScanImages(prev.general?.scanImages, prev.general);
      if (rows.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          scanImages: rows.filter((row) => row.id !== rowId),
        },
      };
    });

  const updateGeneralPhoto = (photoId, field, value) =>
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        generalPhotos: normalizeGeneralPhotos(prev.general?.generalPhotos).map((item) =>
          item.id === photoId ? { ...item, [field]: value } : item,
        ),
      },
    }));

  const addGeneralPhoto = () =>
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        generalPhotos: [...normalizeGeneralPhotos(prev.general?.generalPhotos), createGeneralPhoto()],
      },
    }));

  const removeGeneralPhoto = (photoId) =>
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        generalPhotos: normalizeGeneralPhotos(prev.general?.generalPhotos).filter(
          (item) => item.id !== photoId,
        ),
      },
    }));

  const updateUtmGridTestReport = (reportIndex, field, value) =>
    setReportData((prev) => {
      const reports = normalizeUtmGridTestReports(prev.general?.utmGridTestReport);
      return {
        ...prev,
        general: {
          ...prev.general,
          utmGridTestReport: reports.map((report, index) =>
            index === reportIndex ? { ...report, [field]: value } : report,
          ),
        },
      };
    });

  const updateUtmGridTestReportMetadata = (reportIndex, field, value) =>
    setReportData((prev) => {
      const reports = normalizeUtmGridTestReports(prev.general?.utmGridTestReport);
      return {
        ...prev,
        general: {
          ...prev.general,
          utmGridTestReport: reports.map((report, index) =>
            index === reportIndex
              ? { ...report, metadata: { ...report.metadata, [field]: value } }
              : report,
          ),
        },
      };
    });

  const updateUtmGridTestReportRow = (reportIndex, rowIndex, field, value) =>
    setReportData((prev) => {
      const reports = normalizeUtmGridTestReports(prev.general?.utmGridTestReport);
      return {
        ...prev,
        general: {
          ...prev.general,
          utmGridTestReport: reports.map((report, index) =>
            index === reportIndex
              ? {
                  ...report,
                  rows: report.rows.map((row, currentRowIndex) =>
                    currentRowIndex === rowIndex ? { ...row, [field]: value } : row,
                  ),
                }
              : report,
          ),
        },
      };
    });

  const addUtmGridTestReport = () =>
    setReportData((prev) => ({
      ...prev,
      general: {
        ...prev.general,
        utmGridTestReport: [
          ...normalizeUtmGridTestReports(prev.general?.utmGridTestReport),
          normalizeUtmGridTestReport(),
        ],
      },
    }));

  const removeUtmGridTestReport = (reportIndex) =>
    setReportData((prev) => {
      const reports = normalizeUtmGridTestReports(prev.general?.utmGridTestReport);
      if (reports.length <= 1) return prev;
      return {
        ...prev,
        general: {
          ...prev.general,
          utmGridTestReport: reports.filter((_, index) => index !== reportIndex),
        },
      };
    });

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
      if (target.kind === "scan-image") {
        setReportData((prev) => ({
          ...prev,
          general: {
            ...prev.general,
            scanImages: normalizeScanImages(
              prev.general?.scanImages,
              prev.general,
            ).map((row) =>
              row.id === target.rowId
                ? { ...row, [target.field]: uploadedUrl }
                : row,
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
            generalPhotos: normalizeGeneralPhotos(prev.general?.generalPhotos).map((item) =>
              item.id === target.photoId ? { ...item, photo: uploadedUrl } : item,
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

  const handleGeneralPhotoUpload = async (photoId, file) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label: "general photo",
          target: { kind: "general-photo", photoId },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, "general photo");
      updateGeneralPhoto(photoId, "photo", url);
      toast.success("General photo uploaded.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to upload the general photo."));
    }
  };

  const handleScanImageUpload = async (rowId, field, file, label) => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await queueOfflineUpload({
          file,
          label,
          target: { kind: "scan-image", rowId, field },
        });
        return;
      }
      const url = await uploadImageToCloudinary(file, label);
      updateScanImageRow(rowId, field, url);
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

  const updateUtmExpressSummary = (field, value) => {
    setReportData((prev) => ({
      ...prev,
      utmExpressSummary: {
        ...normalizeUtmExpressSummary(prev.utmExpressSummary),
        [field]: value,
      },
    }));
  };

  const updateUtmExpressSummaryRow = (rowIndex, field, value) => {
    setReportData((prev) => {
      const summary = normalizeUtmExpressSummary(prev.utmExpressSummary);
      return {
        ...prev,
        utmExpressSummary: {
          ...summary,
          rows: summary.rows.map((row, index) =>
            index === rowIndex ? { ...row, [field]: value } : row,
          ),
        },
      };
    });
  };

  const addUtmExpressSummaryRow = () => {
    setReportData((prev) => {
      const summary = normalizeUtmExpressSummary(prev.utmExpressSummary);
      return {
        ...prev,
        utmExpressSummary: {
          ...summary,
          rows: [
            ...summary.rows,
            {
              tmlNumber: String(summary.rows.length + 1),
              description: "",
              nominalThickness: "",
              minimumThickness: "",
              maximumThickness: "",
              wallLoss: "",
              wallLossPercent: "",
            },
          ],
        },
      };
    });
  };

  const removeUtmExpressSummaryRow = (rowIndex) => {
    setReportData((prev) => {
      const summary = normalizeUtmExpressSummary(prev.utmExpressSummary);
      if (summary.rows.length <= 1) return prev;
      return {
        ...prev,
        utmExpressSummary: {
          ...summary,
          rows: summary.rows.filter((_, index) => index !== rowIndex),
        },
      };
    });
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
        objectInformation: Object.fromEntries(
          Object.keys(PEC_GENERAL_INFORMATION_DEFAULTS.objectInformation).map(
            (field) => [field, asText(g.objectInformation?.[field])],
          ),
        ),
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
        autScanSummary: normalizeAutScanSummaryRows(g.autScanSummary).map((row) => ({
          zoneName: asText(row.zoneName),
          scanLocation: asText(row.scanLocation),
          minimumThickness: asText(row.minimumThickness),
        })),
        autScanDetails: normalizeAutScanDetailsRows(g.autScanDetails).map((row) => ({
          zoneNumber: asText(row.zoneNumber),
          axialLength: asText(row.axialLength),
          circumferentialLength: asText(row.circumferentialLength),
          nominalThickness: asText(row.nominalThickness),
          corrosionAllowance: asText(row.corrosionAllowance),
          minimumThickness: asText(row.minimumThickness),
          wallLoss: asText(row.wallLoss),
          axialLocation: asText(row.axialLocation),
          circumferentialLocation: asText(row.circumferentialLocation),
        })),
        fviFindings: normalizeFviFindings(g.fviFindings).map((finding) =>
          Object.fromEntries(
            Object.keys(FVI_FINDING_DEFAULTS).map((field) => [
              field,
              asText(finding[field]),
            ]),
          ),
        ),
        fviAnomalyReport: {
          equipmentNumber: asText(
            normalizeFviAnomalyReport(g.fviAnomalyReport).equipmentNumber,
          ),
          rows: normalizeFviAnomalyReport(g.fviAnomalyReport).rows.map((row) => ({
            anomaly: asText(row.anomaly),
            damage: asText(row.damage),
            location: asText(row.location),
            commentDescription: asText(row.commentDescription),
            recommendation: asText(row.recommendation),
            generalViewImage: asText(row.generalViewImage),
            closeViewImage: asText(row.closeViewImage),
          })),
        },
        fviChecklist: {
          vesselEquipmentNumber: asText(
            normalizeFviChecklist(g.fviChecklist).vesselEquipmentNumber,
          ),
          rows: normalizeFviChecklist(g.fviChecklist).rows.map((row) => ({
            itemNumber: asText(row.itemNumber),
            section: asText(row.section),
            description: asText(row.description),
            ok: asText(row.ok),
            anomaly: asText(row.anomaly),
            anomalyNumber: asText(row.anomalyNumber),
          })),
        },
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
        generalDrawingImage: asText(g.generalDrawingImage || g.isoImage),
        generalDrawingImageNote: asText(g.generalDrawingImageNote || g.isoImageNote),
        generalDrawingPlanImage: asText(g.generalDrawingPlanImage),
        utmGridPlanImage: asText(g.utmGridPlanImage),
        scanImages: normalizeScanImages(g.scanImages, g).map((row, index) => ({
          id: asText(row.id || `scan-image-${index + 1}`),
          zoneName: asText(row.zoneName),
          waveformCapture: asText(row.waveformCapture),
          areaImage: asText(row.areaImage),
          limitationComment: asText(row.limitationComment),
        })),
        generalPhotos: normalizeGeneralPhotos(g.generalPhotos).map((item) => ({
          id: asText(item.id),
          photo: asText(item.photo),
          caption: asText(item.caption),
        })),
        utmGridTestReport: normalizeUtmGridTestReports(g.utmGridTestReport).map((report) => ({
          ...report,
          descriptionSection: asText(report.descriptionSection),
          metadata: Object.fromEntries(
            Object.entries(report.metadata).map(([field, value]) => [field, asText(value)]),
          ),
          rows: report.rows.map((row) =>
            Object.fromEntries(
              Object.entries(row).map(([field, value]) => [field, asText(value)]),
            ),
          ),
          remarks: asText(report.remarks),
        })),
        autScanPlanViewImage: asText(g.autScanPlanViewImage),
        isoImage: asText(g.isoImage),
        isoImageNote: asText(g.isoImageNote),
        equipmentCalibrationCertificate: asText(g.equipmentCalibrationCertificate),
        equipmentCalibrationCertificateNote: asText(g.equipmentCalibrationCertificateNote),
        inspectorCertificate: asText(g.inspectorCertificate),
        inspectorCertificateNote: asText(g.inspectorCertificateNote),
        inspectedEquipmentImage: asText(g.inspectedEquipmentImage),
        inspectedEquipmentImageNote: asText(g.inspectedEquipmentImageNote),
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
      utmExpressSummary: {
        description: asText(
          reportData.utmExpressSummary?.description ??
            UTM_EXPRESS_SUMMARY_DEFAULTS.description,
        ),
        rows: normalizeUtmExpressSummary(reportData.utmExpressSummary).rows.map(
          (row) => ({
            tmlNumber: asText(row.tmlNumber),
            description: asText(row.description),
            nominalThickness: asText(row.nominalThickness),
            minimumThickness: asText(row.minimumThickness),
            maximumThickness: asText(row.maximumThickness),
            wallLoss: asText(row.wallLoss),
            wallLossPercent: asText(row.wallLossPercent),
          }),
        ),
      },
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
      toast.success("Ultrasonic Thickness report saved.");
    } catch (error) {
      toast.error(getToastErrorMessage(error, "Unable to save the ultrasonic thickness report."));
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
      <AutWebView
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
                  <ShieldCheck className="text-orange-500" /> AUTOMATED ULTRASONIC TEST (AUT) INSPECTION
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
                <div className="overflow-x-auto rounded-sm border border-slate-600">
                  <table className="w-full table-fixed border-collapse text-xs text-slate-200">
                    <colgroup>
                      <col className="w-[80%]" />
                      <col className="w-[20%]" />
                    </colgroup>
                    <tbody>
                      {AUT_TOC_ENTRIES.map((entry) => (
                        <tr key={entry} className="bg-slate-950/40">
                          <td className="border border-slate-600 px-2 py-1">{entry}</td>
                          <td className="border border-slate-600 px-2 py-1" aria-label={`Page number for ${entry}`} />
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
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                  Executive Summary
                </h2>
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                      Scope / Overview of Inspection
                    </label>
                    <textarea
                      value={reportData.inspection.scope || ""}
                      onChange={(event) => handleChange("inspection", "scope", event.target.value)}
                      placeholder="Inspector to summarize scan lengths completed, areas inaccessible and reason, data collection method, and overall outcome of the AUT/UT/UM/FVI inspection."
                      aria-label="Scope / Overview of Inspection"
                      rows={4}
                      required
                      className="resize-none rounded-sm border border-slate-800 bg-slate-950 p-3 text-sm text-white outline-none transition-all placeholder:italic placeholder:text-slate-600 focus:border-orange-500"
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                      Key Findings / Observations
                    </label>
                    <textarea
                      value={reportData.inspection.findings || ""}
                      onChange={(event) => handleChange("inspection", "findings", event.target.value)}
                      placeholder="Inspector to summarize the most significant anomalies and their damage class."
                      aria-label="Key Findings / Observations"
                      rows={4}
                      required
                      className="resize-none rounded-sm border border-slate-800 bg-slate-950 p-3 text-sm text-white outline-none transition-all placeholder:italic placeholder:text-slate-600 focus:border-orange-500"
                    />
                  </div>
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

              <section className="space-y-4" id="toc-general-drawing">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">
                  GENERAL DRAWING
                </h2>
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                      GENERAL ARRANGEMENT/NOZZLE ORIENTATION DRAWING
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
                            handleGeneralImageUpload("generalDrawingImage", file, "general drawing");
                            event.target.value = "";
                          }}
                        />
                      </label>
                      {reportData.general.generalDrawingImage || reportData.general.isoImage ? (
                        <>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Drawing attached</span>
                          <button
                            type="button"
                            onClick={() => {
                              handleChange("general", "generalDrawingImage", "");
                              handleChange("general", "isoImage", "");
                            }}
                            className="text-[10px] font-bold uppercase tracking-widest text-red-400 hover:text-red-300"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] uppercase tracking-widest text-slate-500">No drawing uploaded</span>
                      )}
                    </div>
                    {reportData.general.generalDrawingImage || reportData.general.isoImage ? (
                      <>
                        <img
                          src={reportData.general.generalDrawingImage || reportData.general.isoImage}
                          alt="General drawing preview"
                          className="max-h-96 w-full rounded-xl border border-slate-800 bg-white p-3 object-contain"
                        />
                        <TextArea
                          label="Drawing Note"
                          value={reportData.general.generalDrawingImageNote || reportData.general.isoImageNote || ""}
                          onChange={(value) => handleChange("general", "generalDrawingImageNote", value)}
                          placeholder="Add a note for the general drawing"
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="space-y-4" id="toc-aut-scan-summary">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                    AUT Scan Summary
                  </h2>
                  <button
                    type="button"
                    onClick={addAutScanSummaryRow}
                    className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700"
                  >
                    Add More
                  </button>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <table className="w-full min-w-[800px] table-fixed border-collapse text-xs text-slate-100">
                    <thead className="bg-slate-700 text-white">
                      <tr>
                        <th className="w-[10%] border border-slate-500 p-2">SN</th>
                        <th className="w-[25%] border border-slate-500 p-2">Zone Name</th>
                        <th className="w-[35%] border border-slate-500 p-2">Scan Location</th>
                        <th className="w-[20%] border border-slate-500 p-2">Minimum Thickness (mm)</th>
                        <th className="w-[10%] border border-slate-500 p-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {normalizeAutScanSummaryRows(reportData.general?.autScanSummary).map((row, index) => (
                        <tr key={`aut-scan-summary-${index}`}>
                          <td className="border border-slate-700 p-2 text-center">{index + 1}</td>
                          {[["zoneName", "Zone name"], ["scanLocation", "Scan location"], ["minimumThickness", "Minimum thickness (mm)"]].map(([field, label]) => (
                            <td key={field} className="border border-slate-700 p-1">
                              <input
                                value={row[field] || ""}
                                onChange={(event) => updateAutScanSummaryRow(index, field, event.target.value)}
                                aria-label={`${label}, row ${index + 1}`}
                                className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500"
                              />
                            </td>
                          ))}
                          <td className="border border-slate-700 p-1 text-center">
                            {index > 0 ? (
                              <button type="button" onClick={() => removeAutScanSummaryRow(index)} className="text-[10px] font-bold uppercase text-red-400 hover:text-red-300">
                                Remove
                              </button>
                            ) : <span className="text-slate-500">-</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-4" id="toc-aut-scan-details">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                    AUT Scan Summary - Scan Details (Per Zone)
                  </h2>
                  <button
                    type="button"
                    onClick={addAutScanDetailsRow}
                    className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700"
                  >
                    Add More
                  </button>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <table className="w-full min-w-[1500px] table-fixed border-collapse text-xs text-slate-100">
                    <thead className="bg-slate-700 text-white">
                      <tr>
                        <th rowSpan={2} className="w-[8%] border border-slate-500 p-2">Zone Number</th>
                        <th colSpan={2} className="border border-slate-500 p-2">Scan Area (mm)</th>
                        <th rowSpan={2} className="w-[11%] border border-slate-500 p-2">Nominal Thickness (mm)</th>
                        <th rowSpan={2} className="w-[11%] border border-slate-500 p-2">Corrosion Allowance (mm)</th>
                        <th colSpan={4} className="border border-slate-500 p-2">Minimum Thickness and Location</th>
                        <th rowSpan={2} className="w-[10%] border border-slate-500 p-2">Action</th>
                      </tr>
                      <tr>
                        <th className="w-[10%] border border-slate-500 p-2">Axial Length</th>
                        <th className="w-[10%] border border-slate-500 p-2">Circ. Length</th>
                        <th className="w-[11%] border border-slate-500 p-2">Min. Thickness (mm)</th>
                        <th className="w-[9%] border border-slate-500 p-2">Wall Loss (%)</th>
                        <th className="w-[10%] border border-slate-500 p-2">Axial Loc.</th>
                        <th className="w-[10%] border border-slate-500 p-2">Circ. Loc.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {normalizeAutScanDetailsRows(reportData.general?.autScanDetails).map((row, index) => (
                        <tr key={`aut-scan-details-${index}`}>
                          {[["zoneNumber", "Zone number"], ["axialLength", "Axial length (mm)"], ["circumferentialLength", "Circumferential length (mm)"], ["nominalThickness", "Nominal thickness (mm)"], ["corrosionAllowance", "Corrosion allowance (mm)"], ["minimumThickness", "Minimum thickness (mm)"], ["wallLoss", "Wall loss (%)"], ["axialLocation", "Axial location"], ["circumferentialLocation", "Circumferential location"]].map(([field, label]) => (
                            <td key={field} className="border border-slate-700 p-1">
                              <input
                                value={row[field] || ""}
                                onChange={(event) => updateAutScanDetailsRow(index, field, event.target.value)}
                                aria-label={`${label}, scan row ${index + 1}`}
                                className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500"
                              />
                            </td>
                          ))}
                          <td className="border border-slate-700 p-1 text-center">
                            <button type="button" onClick={() => removeAutScanDetailsRow(index)} className="text-[10px] font-bold uppercase text-red-400 hover:text-red-300">Remove</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-4" id="toc-fvi-inspection-findings">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                    FVI Inspection Findings - Anomaly Summary &amp; Description
                  </h2>
                  <button type="button" onClick={addFviFinding} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">
                    Add More
                  </button>
                </div>
                <div className="space-y-4">
                  {normalizeFviFindings(reportData.general?.fviFindings).map((finding, index) => (
                    <div key={`fvi-finding-${index}`} className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">FVI Finding {index + 1}</h3>
                        {index > 0 ? <button type="button" onClick={() => removeFviFinding(index)} className="text-[10px] font-bold uppercase tracking-widest text-red-400">Remove</button> : null}
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {[["serialNumber", "SI No."], ["vesselEquipmentNumber", "Vessel / Equipment Number"], ...FVI_FINDING_FIELDS].map(([field, label]) => (
                          <InputField
                            key={`${field}-${index}`}
                            label={label}
                            value={finding[field] || ""}
                            onChange={(value) => updateFviFinding(index, field, value)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4" id="toc-fvi-anomaly-report">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">FVI Inspection Findings - Anomaly Report</h2>
                  <button type="button" onClick={addFviAnomalyReportRow} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add More</button>
                </div>
                <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <InputField
                    label="Equipment Number"
                    value={normalizeFviAnomalyReport(reportData.general?.fviAnomalyReport).equipmentNumber}
                    onChange={(value) => updateFviAnomalyReport("equipmentNumber", value)}
                  />
                  {normalizeFviAnomalyReport(reportData.general?.fviAnomalyReport).rows.map((row, index) => (
                    <div key={`fvi-anomaly-report-${index}`} className="space-y-4 rounded-lg border border-slate-800 p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">Anomaly {row.anomaly || `${index + 1}.0`}</h3>
                        {index > 0 ? <button type="button" onClick={() => removeFviAnomalyReportRow(index)} className="text-[10px] font-bold uppercase tracking-widest text-red-400">Remove</button> : null}
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        {[["anomaly", "Anomaly"], ["damage", "Damage"], ["location", "Location"]].map(([field, label]) => (
                          <InputField key={field} label={label} value={row[field] || ""} onChange={(value) => updateFviAnomalyReportRow(index, field, value)} />
                        ))}
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <TextArea label="Comment Description" value={row.commentDescription || ""} onChange={(value) => updateFviAnomalyReportRow(index, "commentDescription", value)} />
                        <TextArea label="Remark & Recommendation" value={row.recommendation || ""} onChange={(value) => updateFviAnomalyReportRow(index, "recommendation", value)} />
                      </div>
                      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        {[["generalViewImage", "General View"], ["closeViewImage", "Close View"]].map(([field, label]) => (
                          <div key={field} className="space-y-3 rounded-lg border border-slate-800 p-3">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label} - Anomaly {row.anomaly || index + 1}</p>
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                              <Camera size={14} /> Upload Image
                              <input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleFviAnomalyImageUpload(index, field, file); event.target.value = ""; }} />
                            </label>
                            {row[field] ? <div className="space-y-2"><img src={row[field]} alt={`${label} for anomaly ${row.anomaly}`} className="max-h-64 w-full rounded border border-slate-700 bg-white object-contain" /><button type="button" onClick={() => updateFviAnomalyReportRow(index, field, "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button></div> : <p className="text-xs text-slate-500">No image uploaded</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4" id="toc-fvi-inspection-checklist">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                  FVI Inspection Findings - Checklist
                </h2>
                <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <InputField
                    label="Vessel / Equipment Number"
                    value={normalizeFviChecklist(reportData.general?.fviChecklist).vesselEquipmentNumber}
                    onChange={(value) => updateFviChecklist("vesselEquipmentNumber", value)}
                  />
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] table-fixed border-collapse text-xs text-slate-100">
                      <thead className="bg-slate-700 text-white">
                        <tr>
                          <th className="w-[7%] border border-slate-500 p-2">Item</th>
                          <th className="w-[49%] border border-slate-500 p-2 text-left">Description</th>
                          <th className="w-[12%] border border-slate-500 p-2">OK</th>
                          <th className="w-[12%] border border-slate-500 p-2">Anomaly</th>
                          <th className="w-[20%] border border-slate-500 p-2">Anomaly No.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {normalizeFviChecklist(reportData.general?.fviChecklist).rows.map((row, index, rows) => (
                          <React.Fragment key={`fvi-checklist-${index}`}>
                            {index === 0 || row.section !== rows[index - 1]?.section ? (
                              <tr className="bg-amber-100 text-slate-900">
                                <td colSpan={5} className="border border-slate-500 px-2 py-1 font-bold">{row.section}</td>
                              </tr>
                            ) : null}
                            <tr>
                              <td className="border border-slate-700 p-2 text-center">{row.itemNumber}</td>
                              <td className="border border-slate-700 p-1">
                                <input value={row.description} onChange={(event) => updateFviChecklistRow(index, "description", event.target.value)} aria-label={`FVI checklist description ${row.itemNumber}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" />
                              </td>
                              {["ok", "anomaly"].map((field) => (
                                <td key={field} className="border border-slate-700 p-2 text-center">
                                  <input type="checkbox" checked={row[field] === "Yes"} onChange={(event) => updateFviChecklistRow(index, field, event.target.checked ? "Yes" : "")} aria-label={`${field === "ok" ? "OK" : "Anomaly"} for checklist item ${row.itemNumber}`} className="h-4 w-4 accent-orange-500" />
                                </td>
                              ))}
                              <td className="border border-slate-700 p-1">
                                <input value={row.anomalyNumber} onChange={(event) => updateFviChecklistRow(index, "anomalyNumber", event.target.value)} aria-label={`Anomaly number for checklist item ${row.itemNumber}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" />
                              </td>
                            </tr>
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              <section className="space-y-4" id="toc-utm-express-summary">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">
                    UTM Summary - UTM Express Summary
                  </h2>
                  <button
                    type="button"
                    onClick={addUtmExpressSummaryRow}
                    className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700"
                  >
                    Add More
                  </button>
                </div>
                <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <InputField
                    label="Description / Section"
                    value={normalizeUtmExpressSummary(reportData.utmExpressSummary).description}
                    onChange={(value) => updateUtmExpressSummary("description", value)}
                  />
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1200px] table-fixed border-collapse text-xs text-slate-100">
                      <thead className="bg-slate-700 text-white">
                        <tr>
                          <th className="w-[8%] border border-slate-500 p-2">TML Number</th>
                          <th className="w-[22%] border border-slate-500 p-2">Description</th>
                          <th className="w-[14%] border border-slate-500 p-2">Nominal Thickness (mm)</th>
                          <th className="w-[14%] border border-slate-500 p-2">Min. Thickness (mm)</th>
                          <th className="w-[14%] border border-slate-500 p-2">Max. Thickness (mm)</th>
                          <th className="w-[12%] border border-slate-500 p-2">Wall Loss (mm)</th>
                          <th className="w-[10%] border border-slate-500 p-2">Wall Loss (%)</th>
                          <th className="w-[6%] border border-slate-500 p-2">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {normalizeUtmExpressSummary(reportData.utmExpressSummary).rows.map((row, index) => (
                          <tr key={`utm-express-summary-${index}`}>
                            {[["tmlNumber", "TML number"], ["description", "Description"], ["nominalThickness", "Nominal thickness"], ["minimumThickness", "Minimum thickness"], ["maximumThickness", "Maximum thickness"], ["wallLoss", "Wall loss"], ["wallLossPercent", "Wall loss percent"]].map(([field, label]) => (
                              <td key={field} className="border border-slate-700 p-1">
                                <input
                                  value={row[field] || ""}
                                  onChange={(event) => updateUtmExpressSummaryRow(index, field, event.target.value)}
                                  aria-label={`${label}, row ${index + 1}`}
                                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500"
                                />
                              </td>
                            ))}
                            <td className="border border-slate-700 p-1 text-center">
                              {index > 0 ? <button type="button" onClick={() => removeUtmExpressSummaryRow(index)} className="text-[10px] font-bold uppercase text-red-400 hover:text-red-300">Remove</button> : <span className="text-slate-500">-</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Anomaly Damage Class</h2>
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

              <section className="space-y-4" id="toc-aut-scan-plan-view">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">AUT Scan Plan View</h2>
                <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <p className="text-xs text-slate-400">Upload the AUT equipment outline sketch showing scan zones and locations.</p>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                    <Camera size={14} /> Upload AUT Scan Plan View
                    <input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleGeneralImageUpload("autScanPlanViewImage", file, "AUT scan plan view"); event.target.value = ""; }} />
                  </label>
                  {reportData.general.autScanPlanViewImage ? (
                    <div className="space-y-2">
                      <img src={reportData.general.autScanPlanViewImage} alt="AUT scan plan view" className="max-h-[600px] w-full rounded border border-slate-700 bg-white object-contain" />
                      <button type="button" onClick={() => handleChange("general", "autScanPlanViewImage", "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button>
                    </div>
                  ) : <p className="text-xs text-slate-500">No AUT scan plan view uploaded</p>}
                </div>
              </section>

              <section className="space-y-4" id="toc-general-drawing-plan">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">General Drawing Plan</h2>
                <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <p className="text-xs text-slate-400">Upload the general drawing plan to display on report page 15.</p>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                    <Camera size={14} /> Upload General Drawing Plan
                    <input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleGeneralImageUpload("generalDrawingPlanImage", file, "general drawing plan"); event.target.value = ""; }} />
                  </label>
                  {reportData.general.generalDrawingPlanImage ? (
                    <div className="space-y-2">
                      <img src={reportData.general.generalDrawingPlanImage} alt="General drawing plan" className="max-h-[600px] w-full rounded border border-slate-700 bg-white object-contain" />
                      <button type="button" onClick={() => handleChange("general", "generalDrawingPlanImage", "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button>
                    </div>
                  ) : <p className="text-xs text-slate-500">No general drawing plan uploaded</p>}
                </div>
              </section>

              <section className="space-y-4" id="toc-utm-grid-plan">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">UTM Grid Plan View</h2>
                <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <p className="text-xs text-slate-400">Upload the UTM grid plan showing grid locations, measurements, and inaccessible areas.</p>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                    <Camera size={14} /> Upload UTM Grid Plan View
                    <input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleGeneralImageUpload("utmGridPlanImage", file, "UTM grid plan view"); event.target.value = ""; }} />
                  </label>
                  {reportData.general.utmGridPlanImage ? (
                    <div className="space-y-2">
                      <img src={reportData.general.utmGridPlanImage} alt="UTM grid plan view" className="max-h-[600px] w-full rounded border border-slate-700 bg-white object-contain" />
                      <button type="button" onClick={() => handleChange("general", "utmGridPlanImage", "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button>
                    </div>
                  ) : <p className="text-xs text-slate-500">No UTM grid plan view uploaded</p>}
                </div>
              </section>

              <section className="space-y-4" id="toc-scan-image">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Scan Image</h2>
                  <button type="button" onClick={addScanImageRow} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add More</button>
                </div>
                <div className="space-y-4">
                  {normalizeScanImages(reportData.general?.scanImages, reportData.general).map((row, index) => (
                    <div key={row.id} className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">Scan Image {index + 1}</h3>
                        {index > 0 ? <button type="button" onClick={() => removeScanImageRow(row.id)} className="text-[10px] font-bold uppercase tracking-widest text-red-400">Remove</button> : null}
                      </div>
                      <InputField label="Scan / Zone Name" value={row.zoneName} onChange={(value) => updateScanImageRow(row.id, "zoneName", value)} />
                      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {[["waveformCapture", "A-Scan / B-Scan / C-Scan Waveform Capture"], ["areaImage", "Scan Area"]].map(([field, label]) => (
                      <div key={field} className="space-y-3 rounded-lg border border-slate-800 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                          <Camera size={14} /> Upload Image
                          <input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleScanImageUpload(row.id, field, file, label.toLowerCase()); event.target.value = ""; }} />
                        </label>
                        {row[field] ? <div className="space-y-2"><img src={row[field]} alt={label} className="max-h-72 w-full rounded border border-slate-700 bg-white object-contain" /><button type="button" onClick={() => updateScanImageRow(row.id, field, "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button></div> : <p className="text-xs text-slate-500">No image uploaded</p>}
                      </div>
                    ))}
                  </div>
                      <TextArea label="Limitation / Comment (if any)" value={row.limitationComment} onChange={(value) => updateScanImageRow(row.id, "limitationComment", value)} />
                      <p className="text-xs text-slate-500">The minimum thickness spot details below are populated from the Scan Data measurements.</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4" id="toc-utm-grid-test-report">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] bg-slate-900">Ultrasonic Test Report - UTM Grid</h2>
                  <button type="button" onClick={addUtmGridTestReport} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add More Report</button>
                </div>
                <div className="space-y-5">
                  {normalizeUtmGridTestReports(reportData.general?.utmGridTestReport).map((report, reportIndex) => (
                    <div key={`utm-grid-test-report-${reportIndex}`} className="space-y-5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-center justify-between"><h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">UTM Grid Report {reportIndex + 1}</h3>{reportIndex > 0 && <button type="button" onClick={() => removeUtmGridTestReport(reportIndex)} className="text-[10px] font-bold uppercase text-red-400">Remove Report</button>}</div>
                  <InputField label="Description / Section" value={report.descriptionSection} onChange={(value) => updateUtmGridTestReport(reportIndex, "descriptionSection", value)} />
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {[["locationNozzle", "Location / Nozzle"], ["ndeTechnique", "NDE Technique"], ["equipment", "Equipment"], ["calibrationDueDate", "Calibration Due Date"], ["serialNumber", "Serial No."], ["corrosionAllowance", "Corrosion Allowance"], ["dateOfUtm", "Date of UTM"], ["referenceStandard", "Reference Standard"], ["material", "Material"], ["probe", "Probe"], ["couplant", "Couplant"], ["calibrationBlock", "Calibration Block"], ["scanningLevel", "Scanning Level"], ["amplitudeLinearityCheck", "Amplitude Linearity Check"], ["screenHeightLinearityCheck", "Screen Height Linearity Check"], ["techniqueType", "Technique Type"], ["velocity", "Velocity (m/s)"]].map(([field, label]) => (
                      <InputField key={field} label={label} value={report.metadata[field]} onChange={(value) => updateUtmGridTestReportMetadata(reportIndex, field, value)} />
                    ))}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1500px] table-fixed border-collapse text-xs text-slate-100">
                      <thead className="bg-slate-700 text-white">
                        <tr>
                          {["Location Sr. No.", "Description", "Nominal (mm)", ..."ABCDEFGH".split(""), "Comments", "Action"].map((label) => <th key={label} className="border border-slate-500 p-2">{label}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {report.rows.map((row, index) => (
                          <tr key={`utm-grid-test-row-${index}`}>
                            {[["locationSerialNumber", "Location serial number"], ["description", "Description"], ["nominalThickness", "Nominal thickness"], ..."ABCDEFGH".split("").map((letter) => [letter, `Grid reading ${letter}`]), ["comments", "Comments"]].map(([field, label]) => (
                              <td key={field} className="border border-slate-700 p-1"><input value={row[field] || ""} onChange={(event) => updateUtmGridTestReportRow(reportIndex, index, field, event.target.value)} aria-label={`${label}, report ${reportIndex + 1}, row ${index + 1}`} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100 outline-none focus:border-orange-500" /></td>
                            ))}
                            <td className="border border-slate-700 p-1 text-center">-</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <TextArea label="Remarks" value={report.remarks} onChange={(value) => updateUtmGridTestReport(reportIndex, "remarks", value)} />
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

              <section className="space-y-4" id="toc-general-photos">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-slate-300">General Photos</h2>
                    <p className="mt-1 text-xs text-slate-500">Photos and captions entered here appear in the report’s General Photos pages.</p>
                  </div>
                  <button type="button" onClick={addGeneralPhoto} className="rounded-sm border border-orange-500 bg-orange-600 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white hover:bg-orange-700">Add More Photo</button>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {normalizeGeneralPhotos(reportData.general?.generalPhotos).map((item, index) => (
                    <div key={item.id} className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-orange-400">Photo {index + 1}</h3>
                        <button type="button" onClick={() => removeGeneralPhoto(item.id)} className="text-[10px] font-bold uppercase tracking-widest text-red-400">Remove</button>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-200 hover:border-orange-500">
                        <Camera size={14} /> Upload Photo
                        <input type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) handleGeneralPhotoUpload(item.id, file); event.target.value = ""; }} />
                      </label>
                      {item.photo ? <div className="space-y-2"><img src={item.photo} alt={item.caption || `General photo ${index + 1}`} className="max-h-72 w-full rounded border border-slate-700 bg-white object-contain" /><button type="button" onClick={() => updateGeneralPhoto(item.id, "photo", "")} className="text-[10px] font-bold uppercase text-red-400">Remove image</button></div> : <p className="text-xs text-slate-500">No photo uploaded</p>}
                      <TextArea label="Caption / Description" value={item.caption} onChange={(value) => updateGeneralPhoto(item.id, "caption", value)} />
                    </div>
                  ))}
                  {!normalizeGeneralPhotos(reportData.general?.generalPhotos).length && <p className="text-sm text-slate-500">Add a photo to begin the General Photos section.</p>}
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

export const AutWebView = ({
  reportData,
  companyLogo = "",
  onBack,
  hideControls = false,
}) => {
  const reportRootRef = useRef(null);
  const generalInformation = {
    objectInformation: getAutObjectInformation(reportData?.general),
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
  const autScanSummaryRows = normalizeAutScanSummaryRows(
    reportData?.general?.autScanSummary,
  );
  const autScanSummaryDisplayRows = Array.from(
    { length: Math.max(19, autScanSummaryRows.length) },
    (_, index) => autScanSummaryRows[index] || AUT_SCAN_SUMMARY_DEFAULTS[0],
  );
  const autScanDetailsRows = normalizeAutScanDetailsRows(
    reportData?.general?.autScanDetails,
  );
  const utmExpressSummary = normalizeUtmExpressSummary(
    reportData?.utmExpressSummary,
  );
  const fviFindings = normalizeFviFindings(reportData?.general?.fviFindings);
  const fviAnomalyReport = normalizeFviAnomalyReport(
    reportData?.general?.fviAnomalyReport,
  );
  const fviChecklist = normalizeFviChecklist(reportData?.general?.fviChecklist);
  const scanImageMeasurements = Array.isArray(
    reportData?.general?.scanData?.measurements,
  )
    ? reportData.general.scanData.measurements
    : PEC_SCAN_DATA_DEFAULTS.measurements;
  const scanImages = normalizeScanImages(
    reportData?.general?.scanImages,
    reportData?.general,
  );
  const utmGridTestReports = normalizeUtmGridTestReports(
    reportData?.general?.utmGridTestReport,
  );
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
        galleryNote: item.caption,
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
  const fviAnomalyReportPages = chunkArray(fviAnomalyReport.rows, 2);
  const fviAnomalyReportPageCount = fviAnomalyReportPages.length;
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
  const anomalyReportRows = reportData?.general?.anomalyReport?.length
    ? reportData.general.anomalyReport
    : PEC_ANOMALY_REPORT_DEFAULTS;
  const anomalyReportPageCount = anomalyReportRows.length;
  const scanImagePageCount = scanImages.length;
  const utmGridTestReportCount = utmGridTestReports.length;
  const scanPlanRows = reportData?.general?.scanPlans?.length
    ? reportData.general.scanPlans
    : PEC_SCAN_PLAN_DEFAULTS;
  const scanPlanPageCount = scanPlanRows.length;
  const scanDataPageCount = 1;
  const scanDataPage = 24 + scanImagePageCount + utmGridTestReportCount - 1 + fviAnomalyReportPageCount + anomalyReportPageCount + scanPlanPageCount;
  const narrativePageCount = 1;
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
  const checklistPage = 23 + scanImagePageCount + utmGridTestReportCount - 1 + fviAnomalyReportPageCount + narrativePageCount + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount;
  const checklistPageCount = Math.max(1, checklistPages.length);
  const pipeSupportPage = checklistPage + checklistPageCount;
  const pipeSupportPageCount = Math.max(1, pipeSupportPages.length);
  const schematicPage = pipeSupportPage + pipeSupportPageCount;
  const schematicPageCount = 1;
  const anomalyGuidePage = 4;
  const generalInformationPage = 5;
  const pidPage = 6;
  const isoPage = 7;
  const autScanSummaryPage = 8;
  const autScanDetailsPage = 9;
  const utmExpressSummaryPage = 10;
  const fviInspectionFindingsPage = 11;
  const fviAnomalyReportPage = 12;
  const autScanPlanViewPage = 13;
  const fviInspectionChecklistPage = autScanPlanViewPage + fviAnomalyReportPageCount;
  const generalDrawingPlanPage = fviInspectionChecklistPage + 1;
  const utmGridPlanPage = generalDrawingPlanPage + 1;
  const scanImagePageStart = utmGridPlanPage + 1;
  const utmGridTestReportPage = scanImagePageStart + scanImagePageCount;
  const calibrationCertificatePage = utmGridTestReportPage + utmGridTestReportCount;
  const inspectorCertificatePage = calibrationCertificatePage + 1;
  const wallThicknessSummaryPage = inspectorCertificatePage + 1;
  const scanSummaryPage = wallThicknessSummaryPage + 1;
  const inspectedEquipmentPage = schematicPage + 1;
  const customStartPage =
    24 +
    scanImagePageCount +
    utmGridTestReportCount - 1 +
    fviAnomalyReportPageCount +
    narrativePageCount +
    anomalyReportPageCount +
    scanPlanPageCount +
    scanDataPageCount;
  const customPageCount = Math.max(0, customSectionPages.length);
  const basePagesBeforePhotos =
    customStartPage + customPageCount - 1;
  const photoPageStart = basePagesBeforePhotos + 1;
  const photoPageCount = Math.max(1, photoChunks.length);
  const photoPageEnd = photoPageStart + photoPageCount - 1;
  const signaturePage = photoPageEnd + 1;
  const totalPages = signaturePage;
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
          font-family: "Segoe UI", sans-serif;
        }
        .report-page h2 {
          color: #173f62 !important;
          font-family: "Segoe UI", sans-serif;
          font-size: 16px !important;
          font-weight: 700;
          letter-spacing: 0.015em;
          padding-bottom: 4px;
          text-decoration: none !important;
          border-bottom: 1px solid #cbd5e1;
        }
        .report-page table {
          border-collapse: collapse;
          font-family: "Segoe UI", sans-serif;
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
        .report-page table td {
          border-color: #64748b;
          vertical-align: middle;
        }
        .report-page .pdf-placeholder {
          display: flex !important;
          border-color: #94a3b8 !important;
          background-color: #f8fafc !important;
          color: #64748b !important;
          font-family: "Segoe UI", sans-serif;
          font-size: 10px !important;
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
                  FPSO Integrity Inspection
                </div>

                <div className="mt-16 text-[45px] font-extrabold leading-[1.08] tracking-tight text-blue-700">
                  Automated Ultrasonic Test (AUT) Inspection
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
            <div className="mt-4 w-full px-6">
              <table className="w-full table-fixed border-collapse text-[12px] leading-tight text-black">
                <colgroup>
                  <col className="w-[12%]" />
                  <col className="w-[12%]" />
                  <col className="w-[23%]" />
                  <col className="w-[14%]" />
                  <col className="w-[10%]" />
                  <col className="w-[18%]" />
                  <col className="w-[11%]" />
                </colgroup>
                <tbody>
                  <tr className="bg-white">
                    <td rowSpan={2} className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      REVISION
                    </td>
                    <td rowSpan={2} className="border border-black px-2 py-2 text-blue-700">
                      {pageTwoRevision}
                    </td>
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      INSPECTION START DATE
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700">
                      {inspectionStartDate}
                    </td>
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      REPORT PREPARED BY
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700">
                      {reportData?.signoff?.inspector || reportData?.general?.inspectorName || ""}
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700">
                      {reportData?.signoff?.inspectorSignature ? "Signed" : ""}
                    </td>
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      INSPECTION COMPLETION DATE
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700">
                      {inspectionCompletionDate}
                    </td>
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      REVIEWED BY
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700">
                      {reportData?.signoff?.reviewer || reportData?.signoff?.supervisor || ""}
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700">
                      {reportData?.signoff?.reviewerSignature ? "Signed" : ""}
                    </td>
                  </tr>
                  <tr className="bg-white">
                    <td colSpan={2} className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      EQUIPMENT DESCRIPTION
                    </td>
                    <td colSpan={2} className="border border-black px-2 py-2 text-blue-700">
                      {reportData?.general?.equipment || ""}
                    </td>
                    <td className="border border-black bg-slate-300 text-black px-2 py-2 font-semibold uppercase">
                      APPROVED BY
                    </td>
                    <td className="border border-black px-2 py-2 text-blue-700">
                      {reportData?.signoff?.manager || ""}
                    </td>
                    <td className="border border-black  px-2 py-2 text-blue-700">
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
          <div className="relative flex-1 px-12 pt-12">

            <div className="mx-auto w-full mt-4">
              <h2 className="text-center text-[18px] font-black uppercase underline text-blue-900">
                Table of Contents
              </h2>
              <table className="pdf-avoid-break mt-6 w-full table-fixed border-collapse text-[12px] text-black">
                <colgroup>
                  <col className="w-[80%]" />
                  <col className="w-[20%]" />
                </colgroup>
                <tbody>
                  {AUT_TOC_ENTRIES.map((entry) => (
                    <tr key={entry} className="h-[14px] bg-white">
                      <td className="border border-[#888] px-1 py-0">{entry}</td>
                      <td className="border border-[#888] px-1 py-0" aria-label={`Page number for ${entry}`} />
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
                    <col className="w-[50%]" />
                    <col className="w-[46%]" />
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

        {[0].map((pageIdx) => (
          <React.Fragment key={`narrative-page-${pageIdx}`}>
            <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
              {reportHeader}
              <div className="relative flex-1 px-10 pt-14 pb-10">
                 <div className="flex h-[10mm] shrink-0 items-center justify-center border-b border-black bg-blue-900 text-center text-white text-[16px] font-bold uppercase">
                  Executive Summary
                </div>
                <div className="flex h-[8mm] shrink-0 items-center justify-center  bg-slate-300 px-2 text-center text-[11px] font-bold uppercase">
                  Scope / Overview of Inspection
                </div>
                <div className="min-h-[45mm] flex-[1.1] whitespace-pre-wrap border-b border-black p-2 text-[10px] leading-5">
                  {String(reportData?.inspection?.scope || "").trim() || (
                    <span className="italic text-slate-600">
                      Inspector to summarize scan lengths completed, areas inaccessible and reason, data collection method, and overall outcome of the AUT/UT/UM/FVI inspection.
                    </span>
                  )}
                </div>
                <div className="h-[7mm] shrink-0  bg-slate-300" />
                <div className="flex h-[8mm] shrink-0 items-center justify-center  bg-slate-300 px-2 text-center text-[11px] font-bold uppercase">
                  Key Findings / Observations
                </div>
                <div className="min-h-[45mm] flex-1 whitespace-pre-wrap p-2 text-[10px] leading-5">
                  {String(reportData?.inspection?.findings || "").trim() || (
                    <span className="italic text-slate-600">
                      Inspector to summarize the most significant anomalies and their damage class.
                    </span>
                  )}
                </div>
              </div>

              <div className="relative mt-auto px-12 pb-8">
                <div className="pt-6 border-t-2 border-slate-900/80 text-center">
                  <p className="text-[10px] font-black text-red-600 tracking-[0.4em]">
                    ORIGINAL
                  </p>
                </div>
                <div className="pt-4 text-[10px] font-bold uppercase tracking-widest text-black text-right">
                  Page 3 of {totalPages}
                </div>
              </div>
            </div>
            {pageIdx === 0 ? (
              <>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="relative flex-1 px-2 pt-2 pb-2">
                    <div className="mx-auto w-full max-w-[205mm]">
                      <table className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                        <colgroup>
                          <col className="w-[10%]" />
                          <col className="w-[56%]" />
                          <col className="w-[23%]" />
                          <col className="w-[11%]" />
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
                      <p className="mt-2 whitespace-pre-wrap text-[8px] leading-tight text-black">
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
                    <div className="mx-auto w-full max-w-[200mm]">
                      <table className="w-full table-fixed border-collapse font-serif text-[11px] leading-tight text-black">
  <colgroup>
    <col className="w-[18%]" /><col className="w-[26%]" />
    <col className="w-[18%]" /><col className="w-[38%]" />
  </colgroup>
  <tbody>
    <tr><th colSpan={4} className="border-x border-t-2 border-b border-cyan-500 bg-gray-300 px-2 py-2 text-center text-[16px] font-bold uppercase">Object Information</th></tr>
    {[
      ["Acceptance Code", generalInformation.objectInformation.acceptanceCode, "Tested Welds", generalInformation.objectInformation.testedWelds],
      ["Year of Manufacture", generalInformation.objectInformation.yearOfManufacture, "Manufacturing Code", generalInformation.objectInformation.manufacturingCode],
      ["Nominal Thickness (mm)", generalInformation.objectInformation.nominalThickness || reportData?.general?.scanData?.measurements?.[0]?.nominalThickness, "Couplant Used", generalInformation.objectInformation.couplantUsed],
      ["Material", generalInformation.objectInformation.material, "Calibration Block", generalInformation.objectInformation.calibrationBlock],
      ["Equivalent Size OD (in)", generalInformation.objectInformation.equivalentSizeOD, "", ""],
    ].map(([leftLabel, leftValue, rightLabel, rightValue], index) => (
      <tr key={`object-information-${index}`} className="h-[8mm]">
        <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{leftLabel}</td>
        <td className="border border-gray-500 px-2">{leftValue || ""}</td>
        <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{rightLabel}</td>
        <td className="border border-gray-500 px-2">{rightValue || ""}</td>
      </tr>
    ))}
    <tr><th colSpan={4} className="border border-gray-500 bg-gray-300 px-2 py-2 text-center text-[16px] font-bold uppercase">AUT Equipment Details</th></tr>
    {[
      ["Equipment Name / Brand", generalInformation.equipmentDetails.manufacturer, "Serial Number", generalInformation.equipmentDetails.serialNumber],
      ["Inspection Probe(s)", generalInformation.equipmentDetails.probeType, "Probe Serial Number", generalInformation.equipmentDetails.probeSerialNumber],
      ["Date of Inspection", generalInformation.equipmentDetails.inspectionDate || generalInformation.inspectionResult.startDate, "Calibration Due Date", generalInformation.equipmentDetails.calibrationDueDate],
    ].map(([leftLabel, leftValue, rightLabel, rightValue], index) => (
      <tr key={`aut-equipment-details-${index}`} className="h-[8mm]">
        <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{leftLabel}</td>
        <td className="border border-gray-500 px-2">{leftValue || ""}</td>
        <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{rightLabel}</td>
        <td className="border border-gray-500 px-2">{rightValue || ""}</td>
      </tr>
    ))}
    <tr><th colSpan={4} className="border border-gray-500 bg-gray-300 px-2 py-2 text-center text-[16px] font-bold uppercase">System Settings</th></tr>
    {[
      ["PRF (kHz)", generalInformation.systemSettings.prf, "EHT (Volt)", generalInformation.systemSettings.eht],
      ["Gain (dB)", generalInformation.systemSettings.gain, "Averaging Samples", generalInformation.systemSettings.averagingSample],
      ["Pulse Width (ns)", generalInformation.systemSettings.pulseWidth, "Digitization Rate (MHz)", generalInformation.systemSettings.digitizationRate],
      ["Low Pass Filter (MHz)", generalInformation.systemSettings.lowPassFilter, "High Pass Filter (MHz)", generalInformation.systemSettings.highPassFilter],
      ["Collection Mode", generalInformation.systemSettings.dataAcquisitionMode, "Scan Mode", generalInformation.systemSettings.scanMode],
      ["Probe Angle(s)", generalInformation.systemSettings.probeAngle, "A/D Delay / Width (us)", [generalInformation.systemSettings.adDelay, generalInformation.systemSettings.adWidth].filter(Boolean).join(" / ")],
    ].map(([leftLabel, leftValue, rightLabel, rightValue], index) => (
      <tr key={`aut-system-settings-${index}`} className="h-[8mm]">
        <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{leftLabel}</td>
        <td className="border border-gray-500 px-2">{leftValue || ""}</td>
        <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{rightLabel}</td>
        <td className="border border-gray-500 px-2">{rightValue || ""}</td>
      </tr>
    ))}
  </tbody>
</table>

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
                        GENERAL DRAWING
                      </h2>
                      <h6 className="text-center text-[14px] font-semibold capitalize bg-gray-200 text-black">
                        GENERAL ARRANGEMENT / NOZZLE ORIENTATION DRAWING
                      </h6>
                      <div className="mt-6 flex-1 rounded-sm border border-slate-300 bg-white p-5">
                        {reportData?.general?.generalDrawingImage || reportData?.general?.isoImage ? (
                          <div className="flex h-full flex-col">
                            <img
                              src={reportData.general.generalDrawingImage || reportData.general.isoImage}
                              alt="General drawing"
                              className="h-full max-h-[190mm] w-full object-contain"
                            />
                            {String(reportData?.general?.generalDrawingImageNote || reportData?.general?.isoImageNote || "").trim() ? (
                              <div className="mt-4 border border-slate-300 px-4 py-3 text-[11px] leading-5 text-black">
                                {reportData.general.generalDrawingImageNote || reportData.general.isoImageNote}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="pdf-placeholder flex h-full min-h-[180mm] items-center justify-center rounded-sm border border-dashed border-slate-400 bg-slate-50 px-8 text-center text-[12px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                            Upload General Drawing in the form view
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
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex h-[18mm] shrink-0 items-center justify-center border-b border-blue-700 bg-cyan-500 text-center text-[14px] font-bold uppercase">
                      AUT Scan Summary
                    </div>
                    <div className="flex h-[7mm] shrink-0 items-center justify-center border-b border-black bg-gray-300 text-center text-[11px] font-bold uppercase">
                      Measurement Details
                    </div>
                    <table className="w-full table-fixed border-collapse text-[10px] leading-tight text-black">
                      <colgroup>
                        <col className="w-[5%]" />
                        <col className="w-[31%]" />
                        <col className="w-[31%]" />
                        <col className="w-[33%]" />
                      </colgroup>
                      <thead className="bg-gray-100 text-center font-bold">
                        <tr className="h-[9mm]">
                          <th className="border border-gray-500 px-1">SlNo</th>
                          <th className="border border-gray-500 px-1">Zone Name</th>
                          <th className="border border-gray-500 px-1">Scan Location</th>
                          <th className="border border-gray-500 px-1">Minimum Thickness (mm)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {autScanSummaryDisplayRows.map((row, index) => (
                          <tr key={`aut-scan-summary-report-${index}`} className="h-[8mm]">
                            <td className="border border-gray-500 px-1 text-center">{index + 1}</td>
                            <td className="border border-gray-500 px-1">{row.zoneName}</td>
                            <td className="border border-gray-500 px-1">{row.scanLocation}</td>
                            <td className="border border-gray-500 px-1 text-center">{row.minimumThickness}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="relative mt-auto px-12 pb-6">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {autScanSummaryPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex h-[18mm] shrink-0 items-center justify-center border-b border-blue-700 bg-cyan-500 px-2 text-center text-[14px] font-bold uppercase">
                      AUT Scan Summary - Scan Details (Per Zone)
                    </div>
                    <div className="flex flex-1 items-start px-1 pt-6">
                      <table className="w-full table-fixed border-collapse text-[9px] leading-tight text-black">
                        <colgroup>
                          <col className="w-[10%]" /><col className="w-[12%]" /><col className="w-[12%]" />
                          <col className="w-[12%]" /><col className="w-[12%]" /><col className="w-[12%]" />
                          <col className="w-[10%]" /><col className="w-[10%]" /><col className="w-[10%]" />
                        </colgroup>
                        <thead className="bg-gray-100 text-center font-bold">
                          <tr>
                            <th rowSpan={2} className="border border-gray-500 px-1 py-2">Zone Number</th>
                            <th colSpan={2} className="border border-gray-500 px-1 py-2">Scan Area (mm)</th>
                            <th rowSpan={2} className="border border-gray-500 px-1 py-2">Nominal Thickness (mm)</th>
                            <th rowSpan={2} className="border border-gray-500 px-1 py-2">Corrosion Allowance (mm)</th>
                            <th colSpan={4} className="border border-gray-500 px-1 py-2">Minimum Thickness and Location</th>
                          </tr>
                          <tr>
                            <th className="border border-gray-500 px-1 py-2">Axial Length</th>
                            <th className="border border-gray-500 px-1 py-2">Circ. Length</th>
                            <th className="border border-gray-500 px-1 py-2">Min. Thickness (mm)</th>
                            <th className="border border-gray-500 px-1 py-2">Wall Loss (%)</th>
                            <th className="border border-gray-500 px-1 py-2">Axial Loc.</th>
                            <th className="border border-gray-500 px-1 py-2">Circ. Loc.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {autScanDetailsRows.map((row, index) => (
                            <tr key={`aut-scan-details-report-${index}`} className="h-[10mm]">
                              <td className="border border-gray-500 px-1 text-center">{row.zoneNumber || `Scan ${index + 1}`}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.axialLength}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.circumferentialLength}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.nominalThickness}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.corrosionAllowance}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.minimumThickness}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.wallLoss}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.axialLocation}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.circumferentialLocation}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-6">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {autScanDetailsPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex min-h-[24mm] shrink-0 flex-col items-center justify-center border-b border-blue-700 bg-cyan-500 px-2 py-2 text-center">
                      <div className="text-[14px] font-bold uppercase">UTM Summary - UTM Express Summary</div>
                      <div className="mt-1 text-[11px]">
                        <span className="font-bold">Description/Section: </span>
                        <span className="italic">{utmExpressSummary.description}</span>
                      </div>
                    </div>
                    <table className="w-full table-fixed border-collapse text-[9px] leading-tight text-black">
                      <colgroup>
                        <col className="w-[8%]" /><col className="w-[16%]" />
                        <col className="w-[15%]" /><col className="w-[15%]" />
                        <col className="w-[15%]" /><col className="w-[15%]" />
                        <col className="w-[16%]" />
                      </colgroup>
                      <thead className="bg-gray-100 text-center font-bold">
                        <tr className="h-[9mm]">
                          <th className="border border-gray-500 px-1">TML Number</th>
                          <th className="border border-gray-500 px-1">Description</th>
                          <th className="border border-gray-500 px-1">Nominal Thickness (mm)</th>
                          <th className="border border-gray-500 px-1">Min. Thickness (mm)</th>
                          <th className="border border-gray-500 px-1">Max. Thickness (mm)</th>
                          <th className="border border-gray-500 px-1">Wall Loss (mm)</th>
                          <th className="border border-gray-500 px-1">Wall Loss (%)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {utmExpressSummary.rows.map((row, index) => (
                          <tr key={`utm-express-report-${index}`} className="h-[15mm]">
                            <td className="border border-gray-500 px-1 text-center">{row.tmlNumber}</td>
                            <td className="border border-gray-500 px-1">{row.description}</td>
                            <td className="border border-gray-500 px-1 text-center">{row.nominalThickness}</td>
                            <td className="border border-gray-500 px-1 text-center">{row.minimumThickness}</td>
                            <td className="border border-gray-500 px-1 text-center">{row.maximumThickness}</td>
                            <td className="border border-gray-500 px-1 text-center">{row.wallLoss}</td>
                            <td className="border border-gray-500 px-1 text-center">{row.wallLossPercent}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="relative mt-auto px-12 pb-6">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {utmExpressSummaryPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex min-h-[18mm] shrink-0 items-center justify-center bg-cyan-500 px-3 py-2 text-center text-[13px] font-bold uppercase">
                      FVI Inspection Findings - Anomaly Summary &amp; Description
                    </div>
                    <div className="space-y-3 p-1">
                      {fviFindings.map((finding, findingIndex) => (
                        <table key={`fvi-finding-report-${findingIndex}`} className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                          <colgroup>
                            <col className="w-[16%]" /><col className="w-[17%]" />
                            <col className="w-[16%]" /><col className="w-[17%]" />
                            <col className="w-[16%]" /><col className="w-[18%]" />
                          </colgroup>
                          <tbody>
                            <tr className="h-[8mm] bg-gray-100 font-bold">
                              <td className="border border-gray-500 px-1">SI No.:</td>
                              <td className="border border-gray-500 px-1">{finding.serialNumber || findingIndex + 1}</td>
                              <td className="border border-gray-500 px-1" colSpan={2}>Vessel / Equipment Number:</td>
                              <td className="border border-gray-500 px-1" colSpan={2}>{finding.vesselEquipmentNumber}</td>
                            </tr>
                            {Array.from({ length: Math.ceil(FVI_FINDING_FIELDS.length / 3) }, (_, rowIndex) => (
                              <tr key={`fvi-fields-${findingIndex}-${rowIndex}`} className="h-[8mm]">
                                {FVI_FINDING_FIELDS.slice(rowIndex * 3, rowIndex * 3 + 3).map(([field, label]) => (
                                  <React.Fragment key={field}>
                                    <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{label}</td>
                                    <td className="border border-gray-500 px-1">{finding[field]}</td>
                                  </React.Fragment>
                                ))}
                                {FVI_FINDING_FIELDS.slice(rowIndex * 3, rowIndex * 3 + 3).length < 3
                                  ? <td colSpan={(3 - FVI_FINDING_FIELDS.slice(rowIndex * 3, rowIndex * 3 + 3).length) * 2} className="border border-gray-500" />
                                  : null}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ))}
                      <p className="px-1 text-[8px] italic text-gray-500">Note: Duplicate this sheet / add more below for each additional anomaly summary record raised during the inspection.</p>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-6">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {fviInspectionFindingsPage} of {totalPages}</div>
                  </div>
                </div>
                {fviAnomalyReportPages.map((rows, pageIndex) => (
                  <div key={`fvi-anomaly-report-page-${pageIndex}`} className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                    {reportHeader}
                    <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                      <div className="flex min-h-[16mm] shrink-0 items-center justify-center bg-cyan-500 px-3 py-2 text-center text-[13px] font-bold uppercase">
                        FVI Inspection Findings - Anomaly Report
                      </div>
                      <div className="border-b border-gray-500 bg-gray-100 px-1 py-1 text-[9px] font-bold">
                        Equipment Number: <span className="font-normal">{fviAnomalyReport.equipmentNumber}</span>
                      </div>
                      <div className="flex flex-1 flex-col">
                        {rows.map((row, rowIndex) => (
                          <div key={`fvi-anomaly-entry-${pageIndex}-${rowIndex}`} className="flex flex-1 flex-col border-b border-gray-500 last:border-b-0">
                            <table className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                              <colgroup>
                                <col className="w-[12%]" /><col className="w-[12%]" />
                                <col className="w-[24%]" /><col className="w-[26%]" />
                                <col className="w-[26%]" />
                              </colgroup>
                              <thead className="bg-gray-100 text-center font-bold">
                                <tr className="h-[6mm]">
                                  <th className="border border-gray-500 px-1">Anomaly</th>
                                  <th className="border border-gray-500 px-1">Damage</th>
                                  <th className="border border-gray-500 px-1">Location</th>
                                  <th className="border border-gray-500 px-1">Comment Description</th>
                                  <th className="border border-gray-500 px-1">Remark &amp; Recommendation</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="h-[8mm] text-center">
                                  <td className="border border-gray-500 px-1">{row.anomaly}</td>
                                  <td className="border border-gray-500 px-1">{row.damage}</td>
                                  <td className="border border-gray-500 px-1">{row.location}</td>
                                  <td className="border border-gray-500 px-1 text-left">{row.commentDescription}</td>
                                  <td className="border border-gray-500 px-1 text-left">{row.recommendation}</td>
                                </tr>
                              </tbody>
                            </table>
                            <table className="w-full flex-1 table-fixed border-collapse text-[8px] leading-tight text-black">
                              <tbody>
                                <tr className="h-[6mm] bg-gray-200 text-center font-bold uppercase">
                                  <td className="border border-gray-500 px-1">General View</td>
                                  <td className="border border-gray-500 px-1">Close View</td>
                                </tr>
                                <tr>
                                  {[['generalViewImage', 'General View'], ['closeViewImage', 'Close View']].map(([field, label]) => (
                                    <td key={field} className="h-[48mm] border border-gray-500 p-1 text-center">
                                      {row[field] ? <img src={row[field]} alt={`${label} for FVI anomaly ${row.anomaly}`} className="h-[46mm] w-full object-contain" /> : <span className="text-[8px] italic text-gray-400">Insert Photo - {label}</span>}
                                    </td>
                                  ))}
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="relative mt-auto px-12 pb-5">
                      <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                      <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {fviAnomalyReportPage + pageIndex} of {totalPages}</div>
                    </div>
                  </div>
                ))}
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex h-[18mm] shrink-0 items-center justify-center bg-cyan-500 px-3 text-center text-[13px] font-bold uppercase">Scan Plan</div>
                    <div className="flex h-[7mm] shrink-0 items-center justify-center border-b border-gray-500 bg-gray-200 text-center text-[10px] font-bold uppercase">AUT Scan Plan View</div>
                    <div className="flex min-h-0 flex-1 flex-col border-b border-gray-500">
                      <div className="flex flex-1 items-center justify-center p-3">
                        {reportData?.general?.autScanPlanViewImage ? (
                          <img src={reportData.general.autScanPlanViewImage} alt="AUT equipment scan plan view" className="max-h-full max-w-full object-contain" />
                        ) : (
                          <p className="max-w-[180mm] text-center text-[9px] italic text-gray-400">Insert equipment outline sketch showing AUT scan zone locations (Scan 1, Scan 2, ...), block positions (including block, nozzle, ring positions, and AUT inaccessible areas).</p>
                        )}
                      </div>
                    </div>
                    <div className="grid shrink-0 grid-cols-1 bg-gray-200 text-[8px] leading-tight text-black">
                      <div className="border-b border-gray-500 px-1 py-1 font-bold">LEGEND: This is a template; create your own for your drawing</div>
                      {["AUT Scan Area", "Name Plate", "UTM Grid Mapping", "Weld", "Nozzle", "Entrance to Skirt", "Manhole", "AUT Inaccessible Area", "UTM Inaccessible Area"].map((entry) => (
                        <div key={entry} className="border-b border-gray-500 px-1 py-[2px]">▪ {entry}</div>
                      ))}
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {autScanPlanViewPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex min-h-[18mm] shrink-0 items-center justify-center bg-cyan-500 px-3 py-2 text-center text-[13px] font-bold uppercase">
                      FVI Inspection Findings - Checklist
                    </div>
                    <div className="border-b border-gray-500 px-1 py-1 text-[9px] font-bold">
                      Vessel Equipment Number: <span className="font-normal">{fviChecklist.vesselEquipmentNumber}</span>
                    </div>
                    <table className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                      <colgroup>
                        <col className="w-[7%]" /><col className="w-[56%]" />
                        <col className="w-[12%]" /><col className="w-[12%]" />
                        <col className="w-[13%]" />
                      </colgroup>
                      <thead className="bg-gray-100 text-center font-bold">
                        <tr className="h-[12mm]">
                          <th className="border border-gray-500 px-1">Item</th>
                          <th className="border border-gray-500 px-1">Description</th>
                          <th className="border border-gray-500 px-1">OK</th>
                          <th className="border border-gray-500 px-1">Anomaly</th>
                          <th className="border border-gray-500 px-1">Anomaly No.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fviChecklist.rows.map((row, index, rows) => (
                          <React.Fragment key={`fvi-checklist-report-${index}`}>
                            {index === 0 || row.section !== rows[index - 1]?.section ? (
                              <tr className="h-[6mm] bg-amber-100 font-bold">
                                <td colSpan={5} className="border border-gray-500 px-1">{row.section}</td>
                              </tr>
                            ) : null}
                            <tr className="h-[7mm]">
                              <td className="border border-gray-500 px-1 text-center">{row.itemNumber}</td>
                              <td className="border border-gray-500 px-1">{row.description}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.ok === "Yes" ? "X" : ""}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.anomaly === "Yes" ? "X" : ""}</td>
                              <td className="border border-gray-500 px-1 text-center">{row.anomalyNumber}</td>
                            </tr>
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="relative mt-auto px-12 pb-6">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {fviInspectionChecklistPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex h-[18mm] shrink-0 items-center justify-center bg-cyan-500 px-3 text-center text-[13px] font-bold uppercase">Scan Plan</div>
                    <div className="flex h-[7mm] shrink-0 items-center justify-center border-b border-gray-500 bg-gray-200 text-center text-[10px] font-bold uppercase">General Drawing Plan</div>
                    <div className="flex min-h-0 flex-1 flex-col border-b border-gray-500">
                      <div className="flex flex-1 items-center justify-center p-3">
                        {reportData?.general?.generalDrawingPlanImage ? (
                          <img src={reportData.general.generalDrawingPlanImage} alt="General drawing plan" className="max-h-full max-w-full object-contain" />
                        ) : (
                          <p className="text-center text-[9px] italic text-gray-400">Insert general drawing plan</p>
                        )}
                      </div>
                    </div>
                    <div className="grid shrink-0 grid-cols-1 bg-gray-200 text-[8px] leading-tight text-black">
                      <div className="border-b border-gray-500 px-1 py-1 font-bold">LEGEND: This is a template; create your own for your drawing</div>
                      {["AUT Scan Area", "Name Plate", "UTM Grid Mapping", "Weld", "Nozzle", "Entrance to Skirt", "Manhole", "AUT Inaccessible Area", "UTM Inaccessible Area"].map((entry) => (
                        <div key={`general-plan-legend-${entry}`} className="border-b border-gray-500 px-1 py-[2px]"><span className="mr-1 inline-block h-1 w-1 border border-black" />{entry}</div>
                      ))}
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {generalDrawingPlanPage} of {totalPages}</div>
                  </div>
                </div>
                <div className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex h-[18mm] shrink-0 items-center justify-center bg-cyan-500 px-3 text-center text-[13px] font-bold uppercase">Scan Plan</div>
                    <div className="flex h-[7mm] shrink-0 items-center justify-center border-b border-gray-500 bg-gray-200 text-center text-[10px] font-bold uppercase">UTM Grid Plan View</div>
                    <div className="flex min-h-0 flex-1 flex-col border-b border-gray-500">
                      <div className="flex flex-1 items-center justify-center p-3">
                        {reportData?.general?.utmGridPlanImage ? (
                          <img src={reportData.general.utmGridPlanImage} alt="UTM grid plan view" className="max-h-full max-w-full object-contain" />
                        ) : (
                          <p className="max-w-[180mm] text-center text-[9px] italic text-gray-400">Insert an isometric drawing showing UTM grid locations/locations, measurement IDs, component shell course and block positions.</p>
                        )}
                      </div>
                    </div>
                    <div className="grid shrink-0 grid-cols-1 bg-gray-200 text-[8px] leading-tight text-black">
                      <div className="border-b border-gray-500 px-1 py-1 font-bold">LEGEND: This is a template; create your own for your drawing</div>
                      {["AUT Scan Area", "Name Plate", "UTM Grid Mapping", "Weld", "Nozzle", "Entrance to Skirt", "Manhole", "AUT Inaccessible Area", "UTM Inaccessible Area"].map((entry) => (
                        <div key={`utm-grid-legend-${entry}`} className="border-b border-gray-500 px-1 py-[2px]"><span className="mr-1 inline-block h-1 w-1 border border-black" />{entry}</div>
                      ))}
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {utmGridPlanPage} of {totalPages}</div>
                  </div>
                </div>
                {scanImages.map((scanImage, scanImageIndex) => (
                  <div key={scanImage.id} className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                    {reportHeader}
                    <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex h-[17mm] shrink-0 items-center justify-center bg-cyan-500 px-3 text-center text-[13px] font-bold uppercase">Scan Image</div>
                    <div className="grid h-[8mm] shrink-0 grid-cols-[20%_80%] border-b border-gray-500 text-[9px] font-bold">
                      <div className="border-r border-gray-500 px-1 py-1">Scan / Zone Name:</div>
                      <div className="px-1 py-1">{scanImage.zoneName}</div>
                    </div>
                    <div className="flex h-[7mm] shrink-0 items-center justify-center border-b border-gray-500 bg-gray-200 text-center text-[9px] font-bold uppercase">A-Scan | B-Scan | C-Scan Waveform Capture</div>
                    <div className="flex min-h-0 flex-1 items-center justify-center border-b border-gray-500 p-3">
                      {scanImage.waveformCapture ? (
                        <img src={scanImage.waveformCapture} alt="A-scan, B-scan and C-scan waveform capture" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <p className="max-w-[180mm] text-center text-[9px] italic text-gray-400">Paste AUT instrument screen capture here - A-scan, B-scan and C-scan (common map) views from OmniScan (equivalent data accepted).</p>
                      )}
                    </div>
                    <div className="grid shrink-0 grid-cols-[64%_36%] text-[7px] leading-tight text-black">
                      <div>
                        <div className="grid grid-cols-1 border-b border-gray-500 bg-gray-200 px-1 py-1 text-center text-[8px] font-bold uppercase">Scan Summary - Minimum Thickness Spot Details</div>
                        <table className="w-full table-fixed border-collapse text-center">
                          <colgroup><col className="w-[28%]" /><col className="w-[18%]" /><col className="w-[18%]" /><col className="w-[18%]" /><col className="w-[18%]" /></colgroup>
                          <thead className="bg-gray-100 font-bold">
                            <tr className="h-[12mm]">
                              {["Zone Number", "Axial Length (mm)", "Circ. Length (mm)", "Nominal Thickness (mm)", "Corrosion Allowance (mm)"].map((label) => <th key={label} className="border border-gray-500 px-1">{label}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {scanImageMeasurements.map((row, index) => (
                              <React.Fragment key={`scan-image-measurement-${row.id || index}`}>
                                <tr className="h-[8mm]">
                                  {[row.zone, row.scanAreaLength, row.scanAreaCircumference, row.nominalThickness, row.corrosionAllowance].map((value, cellIndex) => <td key={cellIndex} className="border border-gray-500 px-1">{value || ""}</td>)}
                                </tr>
                                <tr className="h-[10mm] bg-gray-100 font-bold">
                                  {["Min. Thickness (mm)", "Wall Thickness Loss (%)", "Axial Location", "Circ. Location", "Limitation / Comment (if any)"].map((label) => <td key={label} className="border border-gray-500 px-1">{label}</td>)}
                                </tr>
                                <tr className="h-[10mm]">
                                  {[row.minThickness, row.wallLoss, row.axialLocation, row.circumferentialLocation, scanImage.limitationComment].map((value, cellIndex) => <td key={cellIndex} className="border border-gray-500 px-1">{value || ""}</td>)}
                                </tr>
                              </React.Fragment>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex min-h-[45mm] flex-col border-l border-gray-500">
                        <div className="border-b border-gray-500 bg-gray-200 px-1 py-1 text-center text-[8px] font-bold uppercase">Scan Area</div>
                        <div className="flex flex-1 items-center justify-center p-2">
                          {scanImage.areaImage ? <img src={scanImage.areaImage} alt="Scan area" className="max-h-full max-w-full object-contain" /> : <span className="text-[8px] italic text-gray-400">Insert Scan Area image</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {scanImagePageStart + scanImageIndex} of {totalPages}</div>
                  </div>
                </div>
                ))}
                {utmGridTestReports.map((utmGridTestReport, reportIndex) => (
                <div key={`utm-grid-test-report-page-${reportIndex}`} className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                  {reportHeader}
                  <div className="flex flex-1 flex-col border-x-2 border-b-2 border-blue-700 text-black">
                    <div className="flex min-h-[18mm] shrink-0 flex-col items-center justify-center bg-cyan-500 px-3 py-2 text-center font-serif">
                      <div className="text-[14px] font-bold uppercase">Ultrasonic Test Report - UTM Grid</div>
                      <div className="mt-1 text-[12px] font-bold">Description/Section: <span className="italic">{utmGridTestReport.descriptionSection}</span></div>
                    </div>
                    <table className="w-full table-fixed border-collapse text-[9px] font-serif leading-tight text-black">
                      <colgroup><col className="w-[24%]" /><col className="w-[26%]" /><col className="w-[28%]" /><col className="w-[22%]" /></colgroup>
                      <tbody>
                        <tr className="h-[7mm]">
                          <td className="border border-gray-500 bg-gray-100 px-1 font-bold">Location / Nozzle:</td>
                          <td colSpan={3} className="border border-gray-500 px-1">{utmGridTestReport.metadata.locationNozzle}</td>
                        </tr>
                        {[["ndeTechnique", "equipment"], ["calibrationDueDate", "serialNumber"], ["corrosionAllowance", "dateOfUtm"], ["referenceStandard", "material"], ["probe", "couplant"], ["calibrationBlock", "scanningLevel"], ["amplitudeLinearityCheck", "screenHeightLinearityCheck"], ["techniqueType", "velocity"]].map(([leftField, rightField]) => (
                          <tr key={`${leftField}-${rightField}`} className="h-[7mm]">
                            <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{{ndeTechnique: "NDE Technique", calibrationDueDate: "Calibration Due Date", corrosionAllowance: "Corrosion Allowance", referenceStandard: "Reference Std.", probe: "Probe", calibrationBlock: "Calibration Block", amplitudeLinearityCheck: "Amplitude Linearity Check", techniqueType: "Technique Type"}[leftField]}</td>
                            <td className="border border-gray-500 px-1">{utmGridTestReport.metadata[leftField]}</td>
                            <td className="border border-gray-500 bg-gray-100 px-1 font-bold">{{equipment: "Equipment", serialNumber: "Serial No.", dateOfUtm: "Date of UTM", material: "Material", couplant: "Couplant", scanningLevel: "Scanning Level", screenHeightLinearityCheck: "Screen Height Linearity Check", velocity: "Velocity (m/s)"}[rightField]}</td>
                            <td className="border border-gray-500 px-1">{utmGridTestReport.metadata[rightField]}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <table className="w-full table-fixed border-collapse text-[8px] leading-tight text-black">
                      <colgroup>
                        <col className="w-[15%]" /><col className="w-[8%]" /><col className="w-[8%]" />
                        {Array.from({ length: 8 }, (_, index) => <col key={`grid-reading-col-${index}`} className="w-[6.5%]" />)}
                        <col className="w-[17%]" />
                      </colgroup>
                      <thead>
                        <tr><th colSpan={12} className="border border-gray-500 bg-gray-200 px-1 py-1 text-center text-[10px] font-bold uppercase">UTM Grid Readings (mm)</th></tr>
                        <tr className="h-[10mm] bg-gray-100 text-center font-bold">
                          {["Loc. Sr. No.", "Description", "Nominal (mm)", ..."ABCDEFGH".split(""), "Comments"].map((label) => <th key={label} className="border border-gray-500 px-1">{label}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {utmGridTestReport.rows.map((row, index) => (
                          <tr key={`utm-grid-report-row-${index}`} className="h-[5.5mm] text-center">
                            <td className="border border-gray-500 px-1">{row.locationSerialNumber}</td>
                            <td className="border border-gray-500 px-1">{row.description}</td>
                            <td className="border border-gray-500 px-1">{row.nominalThickness}</td>
                            {"ABCDEFGH".split("").map((letter) => <td key={letter} className="border border-gray-500 px-1">{row[letter]}</td>)}
                            <td className="border border-gray-500 px-1">{row.comments}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <table className="w-full table-fixed border-collapse text-[9px] font-serif text-black">
                      <tbody><tr><td className="w-[17%] border border-gray-500 bg-gray-100 px-1 py-1 font-bold">Remarks:</td><td className="border border-gray-500 px-1 py-1 whitespace-pre-wrap">{utmGridTestReport.remarks}</td></tr></tbody>
                    </table>
                  </div>
                  <div className="relative mt-auto px-12 pb-5">
                    <div className="pt-3 border-t-2 border-slate-900/80 text-center"><p className="text-[10px] font-black text-red-600 tracking-[0.4em]">ORIGINAL</p></div>
                    <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {utmGridTestReportPage + reportIndex} of {totalPages}</div>
                  </div>
                </div>
                ))}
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
                      <table className="mt-1 w-full table-fixed border-collapse text-[5.5px] leading-tight text-black">
                        <colgroup>{Array.from({ length: 13 }, (_, index) => <col key={`scan-col-${index}`} className="w-[7.69%]" />)}</colgroup>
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
                      <table className="mt-1 ml-auto w-[44%] table-fixed border-collapse text-[7px] leading-tight text-black">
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
                        <colgroup><col className="w-[9%]" /><col className="w-[58%]" /><col className="w-[8%]" /><col className="w-[10%]" /><col className="w-[7%]" /><col className="w-[8%]" /></colgroup>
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
                      <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page 15 of {totalPages}</div>
                  </div>
                </div>
                {anomalyReportRows.map((row, index) => (
                  <div key={row.id || `anomaly-report-page-${index}`} className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                    {reportHeader}
                    <div className="relative flex-1 px-2 pt-2 pb-2">
                      <div className="mx-auto w-full max-w-[205mm]">
                        <table className="w-full table-fixed border-collapse text-[10px] leading-tight text-black">
                          <colgroup><col className="w-[14%]" /><col className="w-[14%]" /><col className="w-[18%]" /><col className="w-[27%]" /><col className="w-[27%]" /></colgroup>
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
                      <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {23 + scanImagePageCount + utmGridTestReportCount - 1 + fviAnomalyReportPageCount + index} of {totalPages}</div>
                    </div>
                  </div>
                ))}
                {scanPlanRows.map((plan, index) => (
                  <div key={plan.id || `scan-plan-page-${index}`} className="report-page bg-white text-slate-950 p-0 print:p-0 min-h-[297mm] flex flex-col relative overflow-hidden">
                    {reportHeader}
                    <div className="relative flex-1 px-1 pt-2 pb-2">
                      <div className="mx-auto w-full max-w-[205mm]">
                        <table className="w-full table-fixed border-collapse text-[11px] leading-tight text-black">
                          <colgroup><col className="w-[36%]" /><col className="w-[30%]" /><col className="w-[34%]" /></colgroup>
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
                      <div className="pt-2 text-[10px] font-bold uppercase tracking-widest text-black text-right">Page {23 + scanImagePageCount + utmGridTestReportCount - 1 + fviAnomalyReportPageCount + anomalyReportPageCount + index} of {totalPages}</div>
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
                Page {narrativePageCount + 22 + scanImagePageCount + utmGridTestReportCount - 1 + fviAnomalyReportPageCount + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount + pageIdx} of {totalPages}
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
                Page {narrativePageCount + checklistPageCount + 22 + scanImagePageCount + utmGridTestReportCount - 1 + fviAnomalyReportPageCount + anomalyReportPageCount + scanPlanPageCount + scanDataPageCount + pageIdx} of {totalPages}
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
            <div className="flex flex-1 flex-col border-x border-b border-gray-500 text-black">
              <div className="flex h-[17mm] shrink-0 items-center justify-center bg-cyan-500 text-center text-[12px] font-bold uppercase tracking-wide">General Photos</div>
              <div className="grid flex-1 grid-cols-2 grid-rows-2">
                {Array.from({ length: photosPerPage }, (_, slotIndex) => {
                  const item = pageItems[slotIndex];
                  const globalIdx = pageIdx * photosPerPage + slotIndex;
                  return (
                    <div key={item?.id || `photo-slot-${globalIdx}`} className="flex min-h-0 flex-col border border-gray-500">
                      <div className="flex min-h-0 flex-1 items-center justify-center p-2">
                        {item?.photo ? (
                          <img src={item.photo} alt={item.galleryTitle || `Photo ${globalIdx + 1}`} className="max-h-full max-w-full object-contain" />
                        ) : (
                          <span className="text-[10px] italic text-gray-400">Insert Photo</span>
                        )}
                      </div>
                      <div className="min-h-[8mm] shrink-0 border-t border-gray-500 px-1 py-1 text-[9px] font-bold uppercase">
                        PHOTO {globalIdx + 1}: {item?.galleryNote || item?.galleryTitle || "[Caption / Description]"}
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
                      <div className="mt-1 text-[13px] font-semibold normal-case text-white">
                        Inspector
                      </div>
                    </th>
                    <th className="w-1/3 border-r border-slate-200 bg-blue-900 p-2 text-left text-white">
                      Reviewed by
                      <div className="mt-1 text-[13px] font-semibold normal-case text-white">
                        Lead Inspector
                      </div>
                    </th>
                    <th className="w-1/3 bg-blue-900 p-2 text-left text-white">
                      Verified By
                      <div className="mt-1 text-[13px] font-semibold normal-case text-white">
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

export const UTWebView = AutWebView;
export const VisualWebView = AutWebView;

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

export default Aut;
