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
  type LucideIcon,
} from "lucide-react";

export type NavigationItem = { label: string; href: `#${string}` };
export type IconContentItem = { title: string; description: string; icon: LucideIcon };

export const navigationItems: NavigationItem[] = [
  { label: "Home", href: "#home" },
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "About", href: "#about" },
];

export const challenges: IconContentItem[] = [
  { title: "Market visibility", description: "Reliable information about overseas demand and suitable markets can be difficult to find.", icon: Globe2 },
  { title: "Pricing context", description: "Comparing similar products, positioning, and international price expectations takes time.", icon: BadgeDollarSign },
  { title: "Digital presentation", description: "Strong product stories, consistent details, and professional imagery are not always easy to maintain.", icon: ImageIcon },
  { title: "Export complexity", description: "Documentation, packaging, and market requirements can feel fragmented and unfamiliar.", icon: FileCheck2 },
  { title: "Opportunity discovery", description: "Small businesses need a clearer way to identify promising international pathways.", icon: Compass },
];

export const capabilities: (IconContentItem & { status: string })[] = [
  { title: "Product Understanding", description: "Organise structured product details, with future AI-assisted analysis to help describe craft attributes.", icon: PackageSearch, status: "Planned capability" },
  { title: "Market Intelligence", description: "Explore relevant international opportunities and comparable products as data services are introduced.", icon: SearchCheck, status: "Planned capability" },
  { title: "Pricing Insights", description: "Build toward evidence-supported pricing guidance using clear inputs and comparable market context.", icon: BadgeDollarSign, status: "Future guidance" },
  { title: "Digital Portfolio", description: "Present products consistently through a professional, organised digital collection.", icon: Images, status: "Planned capability" },
  { title: "Export Readiness", description: "Follow practical guidance for preparing product and business information for overseas opportunities.", icon: FileCheck2, status: "Planned guidance" },
  { title: "AI Consultant", description: "Receive future knowledge-based assistance designed to support—not replace—business decisions.", icon: Bot, status: "Future capability" },
];

export const journeySteps = [
  { title: "Create your profile", description: "Set up an account and add essential information about your craft business." },
  { title: "Describe your products", description: "Add product information, materials, techniques, and images in one place." },
  { title: "Explore future insights", description: "Review market context and recommendations as those capabilities become available." },
  { title: "Prepare for opportunities", description: "Organise product and business information for informed international market exploration." },
];

export const targetUsers: IconContentItem[] = [
  { title: "Sri Lankan artisans", description: "Independent makers who want a clearer path from local craft to international discovery.", icon: UserRound },
  { title: "Batik and textile producers", description: "The initial pilot community for product presentation and market-readiness workflows.", icon: Languages },
  { title: "Small craft businesses", description: "Studios and teams seeking practical tools to organise products and business information.", icon: Store },
  { title: "Export-minded entrepreneurs", description: "Founders evaluating international opportunities with care and better context.", icon: BriefcaseBusiness },
];

export const solutionPillars: IconContentItem[] = [
  { title: "One connected workspace", description: "Bring product information, portfolio preparation, and future market guidance together.", icon: Lightbulb },
  { title: "Decisions with context", description: "Support human judgement with clear, explainable information as platform capabilities grow.", icon: SearchCheck },
];
