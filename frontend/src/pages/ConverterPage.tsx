import { useParams } from "react-router-dom";
import Layout from "../components/Layout";
import Heading from "../components/Heading";
import Dropbox from "../components/Dropbox";
import Features from "../components/Features";
import Instructions from "../components/Instruction";
import RelatedTools from "../components/RelatedTools";
import { getConverterHeadingMeta } from "../data/formats";

export default function ConverterPage() {
  const { slug } = useParams<{ slug: string }>();
  const meta = getConverterHeadingMeta(slug);

  return (
    <Layout pageTitle={meta.title} description={meta.subtitle}>
      <Heading slug={slug} />
      <Dropbox defaultTargetHint={meta.targetExt} />
      <Features />
      <Instructions converterType={meta.title} />
      <RelatedTools />
    </Layout>
  );
}
