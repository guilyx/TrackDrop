import { useRoute } from './lib/router.ts';
import Home from './pages/Home.tsx';
import Wallet from './pages/Wallet.tsx';
import Hunt from './pages/Hunt.tsx';
import About from './pages/About.tsx';
import Gas from './pages/Gas.tsx';
import Layout from './components/Layout.tsx';

export default function App() {
  const route = useRoute();
  switch (route.name) {
    case 'wallet':
      return <Wallet key={route.input} input={route.input} autoplay={route.story} />;
    case 'hunt':
      return (
        <Layout active="hunt">
          <Hunt input={route.input} />
        </Layout>
      );
    case 'gas':
      return <Gas key={route.input} input={route.input} />;
    case 'about':
      return (
        <Layout active="about">
          <About />
        </Layout>
      );
    default:
      return (
        <Layout active="home">
          <Home />
        </Layout>
      );
  }
}
