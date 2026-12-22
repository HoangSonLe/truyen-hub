import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ThemeProvider } from './context/ThemeContext';
import { HomePage } from './pages/HomePage';
import { ReaderPage } from './pages/ReaderPage';
import { SketchGalleryPage } from './pages/SketchGalleryPage';
import { StoryDetailPage } from './pages/StoryDetailPage';

// '/truyen-hub/' → '/truyen-hub' (chạy ở gốc domain thì '/')
const ROUTER_BASENAME = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter basename={ROUTER_BASENAME}>
        <div className="flex min-h-screen flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/truyen/:slug" element={<StoryDetailPage />} />
              <Route path="/truyen/:slug/phac-hoa" element={<SketchGalleryPage />} />
              <Route path="/doc/:slug/:chapterNumber" element={<ReaderPage />} />
              <Route path="*" element={<HomePage />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
