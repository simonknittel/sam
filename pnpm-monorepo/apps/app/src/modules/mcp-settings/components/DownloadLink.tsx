import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { FaDownload } from "react-icons/fa";

interface Props {
  /** A file of the API service, which sends it as an attachment */
  readonly url: string;
}

export const DownloadLink = ({ url }: Props) => {
  return (
    <Button2
      as="a"
      href={url}
      variant={Button2Variant.Secondary}
      className="w-fit"
    >
      <FaDownload />
      {new URL(url).pathname.split("/").at(-1)}
    </Button2>
  );
};
