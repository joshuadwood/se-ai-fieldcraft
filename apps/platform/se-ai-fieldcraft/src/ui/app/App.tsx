import { Page } from "@dynatrace/strato-components-preview/layouts";
import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Header } from "./components/Header";
import { SkillsPage } from "./pages/Skills";
import { SkillDetailsPage } from "./pages/SkillDetails";
import { SystemPromptPage } from "./pages/SystemPrompt";
import { TopologyPage } from "./pages/Topology";
import { SettingsPage } from "./pages/Settings";
import { AboutPage } from "./pages/About";
import { FieldNotesPage } from "./pages/FieldNotes";
import { FeedbackPage } from "./pages/Feedback";
import { AdoptionPage } from "./pages/Adoption";
import { CommandPalette } from "./components/CommandPalette";
import { DisclaimerModal } from "./components/DisclaimerModal";

export const App = () => {
  return (
    <Page>
      <Page.Header>
        <Header />
      </Page.Header>
      <Page.Main>
        <DisclaimerModal />
        <CommandPalette />
        <Routes>
          <Route path="/" element={<Navigate to="/skills" replace />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/skills/:id" element={<SkillDetailsPage />} />
          <Route path="/prompt" element={<SystemPromptPage />} />
          <Route path="/topology" element={<TopologyPage />} />
          <Route path="/adoption" element={<AdoptionPage />} />
          <Route path="/field-notes" element={<FieldNotesPage />} />
          <Route path="/feedback" element={<FeedbackPage />} />
          <Route path="/settings/:section?" element={<SettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
        </Routes>
      </Page.Main>
    </Page>
  );
};
