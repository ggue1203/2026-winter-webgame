// 45장: Supabase 연결 설정
// 공개 키(publishable key)만 사용한다. 비밀 키(secret key), DB 비밀번호는 절대 넣지 않는다.
// 데이터 접근은 44장의 GRANT와 RLS 정책으로 제한된다.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const supabase = createClient(
  "https://vbkmvqwggiigeixessrf.supabase.co",
  "sb_publishable_Bgk0OgYVgF7n_5ixX7kCXA_dczdE_LR"
);
