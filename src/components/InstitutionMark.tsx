import { useState } from "react";
import { GraduationCap } from "lucide-react";
import { institutionLogoUrl } from "../api/endpoints";
import { useInstitution } from "../lib/queries";

/**
 * The institution's logo, as the super admin uploaded it, in a white tile; the graduation cap
 * until there is one (or if the image fails to load).
 */
export function InstitutionMark({ tileClassName, iconClassName }: { tileClassName: string; iconClassName: string }) {
  const institution = useInstitution();
  const [failedVersion, setFailedVersion] = useState<number | null>(null);
  const branding = institution.data;
  const showLogo = branding?.hasLogo && failedVersion !== branding.version;

  return (
    <span className={`grid place-items-center overflow-hidden bg-white text-brand-700 shadow-lg ${tileClassName}`}>
      {showLogo ? (
        <img src={institutionLogoUrl(branding.version)} alt="" className="h-full w-full object-contain p-1" onError={() => setFailedVersion(branding.version)} />
      ) : (
        <GraduationCap className={iconClassName} aria-hidden="true" />
      )}
    </span>
  );
}
