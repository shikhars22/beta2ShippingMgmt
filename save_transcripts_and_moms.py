import json
import os

transcripts_dir = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\Transcripts"
mom_dir = r"c:\Users\ShikharKumarGupta\Downloads\code\beta2ShippingMgmt\MOM by AI"
steps_dir = r"C:\Users\ShikharKumarGupta\.gemini\antigravity\brain\700574da-3729-401c-b926-1fe6f004aaf2\.system_generated\steps"

os.makedirs(transcripts_dir, exist_ok=True)
os.makedirs(mom_dir, exist_ok=True)

def read_step_json(s):
    p = os.path.join(steps_dir, str(s), "output.txt")
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)

# 1. Nov 27 Standup Meeting
m_27 = read_step_json(948)
m_27_part2 = read_step_json(953)
t_27_part1 = m_27.get("transcript", "").split("(...truncated,")[0].strip()
t_27_part2 = m_27_part2.get("transcript", "").replace("<<<END TRANSCRIPT>>>", "").strip()
full_transcript_27 = t_27_part1 + "\n" + t_27_part2
summary_27 = m_27.get("summary", "")
link_27 = m_27.get("share_link", "")

with open(os.path.join(transcripts_dir, "2026-11-27_Beta_2_Shipping_Standup_Meeting.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Beta 2 Shipping Standup Meeting\nDate: 2026-11-27\nShare Link: {link_27}\n\n=== TRANSCRIPT ===\n\n{full_transcript_27}\n")

with open(os.path.join(mom_dir, "2026-11-27_Beta_2_Shipping_Standup_Meeting_MOM.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Beta 2 Shipping Standup Meeting\nDate: 2026-11-27\nShare Link: {link_27}\n\n=== MINUTES OF MEETING / AI SUMMARY ===\n\n{summary_27}\n")

# 2. Nov 24 Standup Meeting
m_24 = read_step_json(965)
t_24 = m_24.get("transcript", "").replace("<<<END TRANSCRIPT>>>", "").strip()
summary_24 = m_24.get("summary", "")
link_24 = m_24.get("share_link", "")

with open(os.path.join(transcripts_dir, "2026-11-24_Beta_2_Shipping_Standup_Meeting.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Beta 2 Shipping Standup Meeting\nDate: 2026-11-24\nShare Link: {link_24}\n\n=== TRANSCRIPT ===\n\n{t_24}\n")

with open(os.path.join(mom_dir, "2026-11-24_Beta_2_Shipping_Standup_Meeting_MOM.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Beta 2 Shipping Standup Meeting\nDate: 2026-11-24\nShare Link: {link_24}\n\n=== MINUTES OF MEETING / AI SUMMARY ===\n\n{summary_24}\n")

# 3. Nov 24 Org structure alignment
m_org = read_step_json(969)
t_org = m_org.get("transcript", "").replace("<<<END TRANSCRIPT>>>", "").strip()
summary_org = m_org.get("summary", "")
link_org = m_org.get("share_link", "")

with open(os.path.join(transcripts_dir, "2026-11-24_Org_structure_alignment_with_Saumya.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Org structure alignment with Saumya\nDate: 2026-11-24\nShare Link: {link_org}\n\n=== TRANSCRIPT ===\n\n{t_org}\n")

with open(os.path.join(mom_dir, "2026-11-24_Org_structure_alignment_with_Saumya_MOM.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Org structure alignment with Saumya\nDate: 2026-11-24\nShare Link: {link_org}\n\n=== MINUTES OF MEETING / AI SUMMARY ===\n\n{summary_org}\n")

# 4. Nov 23 Project Discussion
m_23 = read_step_json(966)
m_23_part2 = read_step_json(996)
t_23_part1 = m_23.get("transcript", "").split("(...truncated,")[0].strip()
t_23_part2 = m_23_part2.get("transcript", "").replace("<<<END TRANSCRIPT>>>", "").strip()
full_transcript_23 = t_23_part1 + "\n" + t_23_part2
summary_23 = m_23.get("summary", "")
link_23 = m_23.get("share_link", "")

with open(os.path.join(transcripts_dir, "2026-11-23_Beta_2_Shipping_Project_Discussion.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Beta 2 Shipping Project Discussion\nDate: 2026-11-23\nShare Link: {link_23}\n\n=== TRANSCRIPT ===\n\n{full_transcript_23}\n")

with open(os.path.join(mom_dir, "2026-11-23_Beta_2_Shipping_Project_Discussion_MOM.txt"), "w", encoding="utf-8") as f:
    f.write(f"Meeting: Beta 2 Shipping Project Discussion\nDate: 2026-11-23\nShare Link: {link_23}\n\n=== MINUTES OF MEETING / AI SUMMARY ===\n\n{summary_23}\n")

print("SUCCESS: All 4 Transcripts and 4 MOM files written!")
