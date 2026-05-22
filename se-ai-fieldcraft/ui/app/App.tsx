import { Page } from "@dynatrace/strato-components-preview/layouts";
import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Header } from "./components/Header";
import { SkillsPage } from "./pages/Skills";
import { SkillDetailsPage } from "./pages/SkillDetails";
import { SystemPromptPage } from "./pages/SystemPrompt";
import { TopologyPage } from "./pages/Topology";
import { SettingsPage } from "./pages/Settings";

export const App = () => {
  return (
    <Page>
      <Page.Header>
        <Header />
      </Page.Header>
      <Page.Main>
        <Routes>
          <Route path="/" element={<Navigate to="/skills" replace />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/skills/:id" element={<SkillDetailsPage />} />
          <Route path="/prompt" element={<SystemPromptPage />} />
          <Route path="/topology" element={<TopologyPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </Page.Main>
    </Page>
  );
};
