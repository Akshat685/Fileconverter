import Layout from "../components/Layout";
import Heading from "../components/Heading";
import Dropbox from "../components/Dropbox";
import Features from "../components/Features";
import FileConverters from "../components/Fileconverter";

export default function Homepage() {
  return (
    <Layout>
      <Heading showSculpture />
      <Dropbox />
      <Features />
      <FileConverters />
    </Layout>
  );
}
