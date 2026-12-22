import { siteUrl } from "@/lib/company-address";
import { FormPage, linkStyle } from "@/components/ui";

export default function NotFound() {
  return (
    <FormPage brand="DeskPilot" title="We can't find that page" intro="Check the web address, or go back to the main site.">
      <p><a href={siteUrl("/")} className={linkStyle}>Go to DeskPilot</a></p>
    </FormPage>
  );
}
