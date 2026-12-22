import type { RegistryDescriptor } from "../universal-registry.js";

/**
 * Curated OSINT starting points. These are human-facing references, not
 * executable tools. Each concrete tool must be reviewed and registered as a
 * separate adapter before Effectory can invoke it.
 */
export interface OsintResource {
  id: string;
  name: string;
  url: string;
  description: string;
  capabilities: string[];
  policyNotes: string[];
}

export const OSINT_RESOURCE_CATALOG: OsintResource[] = [
  {
    id: "jivoi-awesome-osint",
    name: "Jivoi Awesome OSINT",
    url: "https://github.com/jivoi/awesome-osint",
    description: "Curated directory of OSINT tools and resources; not an installable package.",
    capabilities: [
      "osint-research",
      "surface-web-osint",
      "deep-web-osint",
      "dark-web-threat-intel",
      "cyber-threat-intel",
      "image-verification",
      "geolocation-analysis",
      "domain-infrastructure-analysis",
      "social-public-source-analysis"
    ],
    policyNotes: [
      "Human-facing catalog only; no tool is installed or executed by registering this resource.",
      "Evaluate each listed project individually for license, maintenance, dependencies, security, cost and data handling.",
      "Use public or lawfully accessible sources and respect privacy, platform terms and applicable law.",
      "Do not acquire, trade, expose or process stolen credentials or unlawfully obtained personal data.",
      "Dark-web work is limited to defensive threat intelligence and reputable reporting; no illicit-market transactions or malware interaction."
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
      resource.description,
      ...resource.policyNotes
    ]
  };
}
