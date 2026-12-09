import type { Meta, StoryObj } from "@storybook/react-webpack5";
import { MemoryRouter } from "react-router";
import { http, HttpResponse } from "msw";
import AdminPage from ".";
const meta = {
  title: "Pages/운영팀/사용자 목록",
  component: AdminPage,
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={["/admin"]}>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: {
    msw: {
      handlers: [
        http.get("*/api/v1/admin/members", () =>
          HttpResponse.json({
            items: [{ memberId: 1, nickname: "준호" }],
            hasNext: false,
          }),
        ),
      ],
    },
  },
} satisfies Meta<typeof AdminPage>;
export default meta;
export const Members: StoryObj<typeof meta> = {};
