import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { useEffect, useRef } from "react";
import { Layout } from "@/components/layout";
import {
  HomePage,
  AlbumListPage,
  AlbumDetailPage,
  ArtistListPage,
  ArtistPage,
  RankingPage,
  SearchPage,
  CategoryPage,
  UserCenterPage,
  AdminDashboard,
  LoginPage,
  OAuthCallback,
} from "@/pages";
import { usePlayerStore, useAlbumStore } from "@/stores";

export default function App() {
  const { initializeAudio, cleanupAudio } = usePlayerStore();
  const { initializeData, isLoading } = useAlbumStore();
  const hasInitialized = useRef(false);

  useEffect(() => {
    if (hasInitialized.current) {
      return;
    }

    initializeAudio();
    initializeData();
    hasInitialized.current = true;

    return () => {
      cleanupAudio();
    };
  }, [initializeAudio, cleanupAudio, initializeData]);

  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
          fontFamily: "system-ui",
          fontSize: "18px",
        }}
      >
        <div>🎵 正在加载音乐库...</div>
      </div>
    );
  }

  return (
    <Router>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/album" element={<AlbumListPage />} />
          <Route path="/album/:id" element={<AlbumDetailPage />} />
          <Route path="/artist" element={<ArtistListPage />} />
          <Route path="/artist/:id" element={<ArtistPage />} />
          <Route path="/ranking" element={<RankingPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/category" element={<CategoryPage />} />
          <Route path="/user" element={<UserCenterPage />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Route>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/oauth/callback" element={<OAuthCallback />} />
      </Routes>
    </Router>
  );
}
