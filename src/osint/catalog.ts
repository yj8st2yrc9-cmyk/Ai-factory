import type { RegistryDescriptor } from "../universal-registry.js";

export type OsintCategory =
  | "catalog"
  | "domain-attack-surface"
  | "public-web-collection"
  | "username-presence"
  | "metadata-forensics"
  | "mobile-forensics"
  | "threat-intelligence"
  | "blockchain-public-data";

export interface OsintResource {
  id: string;
  name: string;
  url: string;
  category: OsintCategory;
  description: string;
  capabilities: string[];
  policyNotes: string[];
}

/**
 * Curated OSINT starting points. Every entry is reference-only: registering it
 * does not install code, create credentials, execute scans or authorize access.
 */
export const OSINT_RESOURCE_CATALOG: OsintResource[] = [
  {
    id: "jivoi-awesome-osint",
    name: "Jivoi Awesome OSINT",
    url: "https://github.com/jivoi/awesome-osint",
    category: "catalog",
    description: "Curated directory of OSINT tools, services and learning resources.",
    capabilities: ["osint-research", "surface-web-osint", "deep-web-osint", "cyber-threat-intel"],
    policyNotes: [
      "Reference index only; each linked project requires a separate maintenance, license, security, cost and privacy review.",
      "A directory listing is not an endorsement and does not mean a tool is installed."
    ]
  },
  {
    id: "osint-framework",
    name: "OSINT Framework",
    url: "https://osintframework.com/",
    category: "catalog",
    description: "Browsable map of public-source research methods and tools.",
    capabilities: ["osint-research", "surface-web-osint", "image-verification", "geolocation-analysis", "domain-infrastructure-analysis"],
    policyNotes: ["Reference-only index; assess each destination independently."]
  },
  {
    id: "spiderfoot",
    name: "SpiderFoot",
    url: "https://github.com/smicallef/spiderfoot",
    category: "public-web-collection",
    description: "Automated OSINT collection and correlation across many public data sources.",
    capabilities: ["osint-research", "surface-web-osint", "domain-infrastructure-analysis", "cyber-threat-intel"],
    policyNotes: [
      "Not installed. Broad collection can expose sensitive information and trigger third-party requests.",
      "Use only on assets and scopes the operator is authorized to investigate; review modules and API costs before enabling."
    ]
  },
  {
    id: "theharvester",
    name: "theHarvester",
    url: "https://github.com/laramies/theHarvester",
    category: "domain-attack-surface",
    description: "Collects publicly exposed domain-related emails, hosts, names and related infrastructure indicators.",
    capabilities: ["surface-web-osint", "domain-infrastructure-analysis", "cyber-threat-intel"],
    policyNotes: [
      "Not installed. Limit use to organization-owned or explicitly authorized domains.",
      "External data sources may require API keys, have quotas or impose terms."
    ]
  },
  {
    id: "owasp-amass",
    name: "OWASP Amass",
    url: "https://github.com/owasp-amass/amass",
    category: "domain-attack-surface",
    description: "Attack-surface mapping and asset discovery for domain infrastructure.",
    capabilities: ["domain-infrastructure-analysis", "surface-web-osint", "cyber-threat-intel"],
    policyNotes: ["Not installed. Active enumeration must be restricted to approved domains and methods."]
  },
  {
    id: "projectdiscovery-subfinder",
    name: "ProjectDiscovery Subfinder",
    url: "https://github.com/projectdiscovery/subfinder",
    category: "domain-attack-surface",
    description: "Passive subdomain discovery using public sources.",
    capabilities: ["domain-infrastructure-analysis", "surface-web-osint"],
    policyNotes: ["Not installed. Keep passive mode and explicit authorized domain scope; review provider quotas."]
  },
  {
    id: "recon-ng",
    name: "Recon-ng",
    url: "https://github.com/lanmaster53/recon-ng",
    category: "public-web-collection",
    description: "Modular reconnaissance framework with third-party source integrations.",
    capabilities: ["osint-research", "surface-web-osint", "domain-infrastructure-analysis", "social-public-source-analysis"],
    policyNotes: ["Not installed. Modules may make external requests or require paid API keys; allowlist modules individually."]
  },
  {
    id: "sherlock",
    name: "Sherlock",
    url: "https://github.com/sherlock-project/sherlock",
    category: "username-presence",
    description: "Checks public websites for account-name presence.",
    capabilities: ["social-public-source-analysis"],
    policyNotes: [
      "Not installed. Use only for self-audits, consented investigations or legitimate public-interest work.",
      "A matching username is not proof of identity; do not infer that accounts belong to the same person."
    ]
  },
  {
    id: "maigret",
    name: "Maigret",
    url: "https://github.com/soxoj/maigret",
    category: "username-presence",
    description: "Public username-presence search across websites with report generation.",
    capabilities: ["social-public-source-analysis"],
    policyNotes: [
      "Not installed. Use only for self-audits, consented investigations or legitimate public-interest work.",
      "Treat matches as leads requiring independent verification, never as identity proof."
    ]
  },
  {
    id: "exiftool",
    name: "ExifTool",
    url: "https://github.com/exiftool/exiftool",
    category: "metadata-forensics",
    description: "Reads and writes metadata in image, video, audio and document formats.",
    capabilities: ["image-verification", "metadata-forensics", "geolocation-analysis"],
    policyNotes: [
      "Not installed. Prefer local read-only metadata extraction; do not modify original evidence.",
      "Location and device metadata can be sensitive; process only files the operator is entitled to examine."
    ]
  },
  {
    id: "mvt",
    name: "Mobile Verification Toolkit (MVT)",
    url: "https://github.com/mvt-project/mvt",
    category: "mobile-forensics",
    description: "Forensic checks for signs of compromise on mobile devices.",
    capabilities: ["cyber-threat-intel", "mobile-forensics"],
    policyNotes: [
      "Not installed. Use only on devices owned by the operator or with explicit authorization.",
      "Forensic acquisition may expose highly sensitive data; isolate evidence and document chain of custody."
    ]
  },
  {
    id: "misp",
    name: "MISP",
    url: "https://github.com/MISP/MISP",
    category: "threat-intelligence",
    description: "Threat-intelligence sharing platform for structured indicators and events.",
    capabilities: ["cyber-threat-intel", "osint-research"],
    policyNotes: [
      "Not installed. Requires separate server, configuration and source-trust review.",
      "Validate indicator provenance, confidence, expiry and sharing restrictions before acting."
    ]
  },
  {
    id: "blockscout",
    name: "Blockscout",
    url: "https://github.com/blockscout/blockscout",
    category: "blockchain-public-data",
    description: "Open-source blockchain explorer with public on-chain transaction and contract data, depending on the deployed chain instance.",
    capabilities: ["blockchain-osint", "wallet-cluster-analysis", "smart-contract-research"],
    policyNotes: [
      "Not installed. Public explorer availability and API quotas vary by chain and operator.",
      "On-chain links are probabilistic context, not proof of common beneficial ownership or real-world identity.",
      "Do not deanonymize private individuals or publish sensitive identity claims from wallet clustering."
    ]
  }
];

export function toOsintRegistryDescriptor(resource: OsintResource): RegistryDescriptor {
  return {
    id: resource.id,
    name: resource.name,
    kind: "human_resource",
    capabilities: [...resource.capabilities],
    transport: "human_ui",
    costStatus: "unknown",
    costEvidence: "unknown",
    configured: true,
    enabled: true,
    availability: "unknown",
    sideEffectClass: "read_only",
    dataRegion: "External resource; data location not verified.",
    retention: "Not applicable to a catalog link; destination handling is not verified.",
    policyNotes: [
      `Reference: ${resource.url}`,
      `OSINT category: ${resource.category}`,
      "Catalog-only reference: no installation, API connection or automated invocation.",
      resource.description,
      ...resource.policyNotes
    ]
  };
}
