/**
 * Every platform the site names, with its icon in /public/logos. `rail: true` puts it in the
 * home page integrations marquee; the rest are looked up by name (AI Employee "connects", case
 * study stacks, quote options, <ToolLogo /> in playbooks).
 */
export interface Tool {
  name: string;
  logo: string;
  rail?: boolean;
  /** Other names the same platform goes by in the copy. */
  aliases?: string[];
}

export const integrations: Tool[] = [
  { name: "Follow Up Boss", logo: "/logos/follow-up-boss.png", rail: true },
  { name: "kvCORE", logo: "/logos/kvcore.png", rail: true },
  { name: "Lofty", logo: "/logos/lofty.png", rail: true },
  { name: "BoomTown", logo: "/logos/boomtown.png" },
  { name: "Dotloop", logo: "/logos/dotloop.png", rail: true },
  { name: "SkySlope", logo: "/logos/skyslope.png", rail: true },
  { name: "Brokermint", logo: "/logos/brokermint.png" },
  { name: "Guesty", logo: "/logos/guesty.png", rail: true },
  { name: "Hostaway", logo: "/logos/hostaway.png", rail: true },
  { name: "Hospitable", logo: "/logos/hospitable.png", rail: true },
  { name: "Airbnb", logo: "/logos/airbnb.png", rail: true },
  { name: "Vrbo", logo: "/logos/vrbo.png" },
  { name: "Breezeway", logo: "/logos/breezeway.png" },
  { name: "PriceLabs", logo: "/logos/pricelabs.png" },
  { name: "ProHost", logo: "/logos/prohost.png" },
  { name: "AppFolio", logo: "/logos/appfolio.png", rail: true },
  { name: "Buildium", logo: "/logos/buildium.png", rail: true },
  { name: "Rent Manager", logo: "/logos/rent-manager.png" },
  { name: "Yardi", logo: "/logos/yardi.png" },
  { name: "Zillow", logo: "/logos/zillow.png", rail: true, aliases: ["Zillow Rental Manager"] },
  { name: "Salesforce", logo: "/logos/salesforce.svg" },
  { name: "HubSpot", logo: "/logos/hubspot.png" },
  { name: "QuickBooks", logo: "/logos/quickbooks.png" },
  { name: "Mailchimp", logo: "/logos/mailchimp.png" },
  { name: "Canva", logo: "/logos/canva.png" },
  { name: "Google Workspace", logo: "/logos/google-workspace.svg", rail: true },
  { name: "Microsoft 365", logo: "/logos/microsoft-365.svg" },
  { name: "Slack", logo: "/logos/slack.svg", rail: true },
];

export function findTool(name: string): Tool | undefined {
  const n = name.toLowerCase();
  return integrations.find((t) => t.name.toLowerCase() === n || t.aliases?.some((a) => a.toLowerCase() === n));
}
