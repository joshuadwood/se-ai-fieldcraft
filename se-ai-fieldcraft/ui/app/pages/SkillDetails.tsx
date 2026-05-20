import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Markdown } from "@dynatrace/strato-components/content";
import { ProgressBar } from "@dynatrace/strato-components/content";
import { getSkill, type Skill } from "../../lib/storage";
import { Section } from "../components/Section";
import { Panel, Badge } from "../components/Panel";

export const SkillDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [skill, setSkill] = useState<Skill | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getSkill(id)
      .then((s) => {
        if (!s) setError("Skill not found.");
        setSkill(s);
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <Flex flexDirection="column" padding={24} gap={20}>
      <Flex alignItems="center" gap={16}>
        <Button variant="default" onClick={() => navigate("/skills")}>
          ← Back to catalog
        </Button>
        <Heading level={2} style={{ margin: 0, color: "#1496FF" }}>
          {skill?.name ?? "Skill"}
        </Heading>
      </Flex>

      {loading && <ProgressBar aria-label="Loading skill…" />}
      {error && (
        <Text color="critical" style={{ fontSize: 13 }}>
          {error} <Link to="/skills">Return to catalog</Link>
        </Text>
      )}

      {skill && (
        <>
          <Section title="Metadata" />
          <Panel
            title={skill.name}
            subtitle={skill.description}
            accentColor="#1496FF"
            badges={
              <>
                <Badge label={skill.source} />
                {skill.category && <Badge label={skill.category} />}
                {skill.model && <Badge label={skill.model} />}
              </>
            }
          >
            {(skill.tags.length > 0 || skill.tools.length > 0) && (
              <Flex gap={4} flexWrap="wrap">
                {skill.tags.map((t) => (
                  <Badge key={`tag-${t}`} label={`#${t}`} />
                ))}
                {skill.tools.map((t) => (
                  <Badge key={`tool-${t}`} label={`tool: ${t}`} />
                ))}
              </Flex>
            )}
            <Text color="secondary" style={{ fontSize: 12 }}>
              Uploaded {new Date(skill.uploadedAt).toLocaleString()} ·{" "}
              {skill.bodyLineCount} lines · {skill.content.length} bytes
            </Text>
          </Panel>

          <Section title="Skill Content" />
          <Panel accentColor="#73BE28">
            <div
              style={{
                background: "var(--dt-color-background-base-default)",
                border: "1px solid var(--dt-color-border-default)",
                borderRadius: 4,
                padding: 16,
                maxHeight: 720,
                overflow: "auto",
              }}
            >
              <Markdown>{skill.content}</Markdown>
            </div>
          </Panel>
        </>
      )}
    </Flex>
  );
};
