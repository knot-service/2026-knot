-- 운영 권한은 가입한 개인 계정에 명시적으로 부여하고 행 삭제로 회수한다.
CREATE TABLE admin_members (
    member_id BIGINT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE
);
