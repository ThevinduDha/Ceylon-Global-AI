import {
  BadgeDollarSign,
  Bot,
  BriefcaseBusiness,
  Compass,
  FileCheck2,
  Globe2,
  ImageIcon,
  Images,
  Languages,
  Lightbulb,
  PackageSearch,
  SearchCheck,
  Store,
  UserRound,
} from "lucide-react";




export const navigationItems = [
  { label: "home", href: "#home" },
  { label: "features", href: "#features" },
  { label: "journey", href: "#how-it-works" },
  { label: "about", href: "#about" },
];

export const challenges = [
  { id: "visibility", icon: Globe2 },
  { id: "pricingContext", icon: BadgeDollarSign },
  { id: "presentation", icon: ImageIcon },
  { id: "complexity", icon: FileCheck2 },
  { id: "discovery", icon: Compass },
];

export const capabilities = [
  { id: "product", icon: PackageSearch, status: "planned" },
  { id: "market", icon: SearchCheck, status: "planned" },
  { id: "pricing", icon: BadgeDollarSign, status: "futureGuidance" },
  { id: "portfolio", icon: Images, status: "planned" },
  { id: "export", icon: FileCheck2, status: "plannedGuidance" },
  { id: "consultant", icon: Bot, status: "future" },
];

export const journeySteps = [
  "profile",
  "describe",
  "insights",
  "prepare",
];

export const targetUsers = [
  { id: "artisans", icon: UserRound },
  { id: "batik", icon: Languages },
  { id: "small", icon: Store },
  { id: "entrepreneurs", icon: BriefcaseBusiness },
];

export const solutionPillars = [
  { id: "workspace", icon: Lightbulb },
  { id: "decisions", icon: SearchCheck },
];
