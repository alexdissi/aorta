-- Sex, for age- and sex-normed references (VO₂ max, body fat) in Aorta Age.
ALTER TABLE users ADD COLUMN sex text CHECK (sex IN ('male', 'female'));
