#!/bin/bash
# The full check suite (b71, b72, b74: LEAP tests deleted with LEAP, retired-words check added; b75: loading film check, start view check; b76: result boards; b77: slingshot ribbons, hit-stop and knock flash; b77b: resize while loading), one list per line; logs each list's exit code and its PASS/FAIL lines to $OUT/suite.log
# and its whole output to $OUT/out/<name>.txt. About 2 hours on the session machine. Server must be on 8765 (from game/:
# setsid nohup python3 -m http.server 8765 --bind 127.0.0.1 &). Never change files while it runs.
# Usage: OUT=/tmp/suite bash tests/run_all.sh
cd "$(dirname "$0")/.."
OUT=${OUT:-/tmp/suite}; L=$OUT/suite.log; mkdir -p $OUT/out; : > $L
# SUITE_ONLY=name,name,... runs only those lists (the GitHub suite splits the lists over 8 jobs: .github/workflows/suite.yml)
run() { name=$1; shift; if [ -n "$SUITE_ONLY" ] && [[ ",$SUITE_ONLY," != *",$name,"* ]]; then return; fi; s=$(date +%s); out=$("$@" 2>&1 < /dev/null); rc=$?; e=$(( $(date +%s) - s ))
  echo "=== $name rc=$rc ${e}s" >> $L; echo "$out" | grep -E "FAIL|PASS|pass|fail|summary|check" | tail -8 >> $L; echo "$out" > $OUT/out/$name.txt; }
B=http://127.0.0.1:8765
run static node tests/static_check.mjs
run config node tests/config_check.mjs
# b117: room in the lane on every globe, one hazard and one tube, off the road slow everywhere; mouse GRIP and BOOST
run lane_room node tests/lane_room_test.mjs
run lane_room_mut node tests/lane_room_test.mjs --mutate
run mouse python3 -I tests/mouse_test.py
# b118: every globe shows its own track and the race has a map; everything on the road can be avoided at 0.3 and 0.5 s reaction
run map python3 -I tests/map_test.py
run map_mut python3 -I tests/map_test.py --mutate
run reaction node tests/reaction_report.mjs 60 --gate
run ride_props python3 -I tools/ride_picks.py --check
run track bash -c "node tests/track_sample.mjs /tmp/t.json >/dev/null && python3 -I tests/track_check.py /tmp/t.json"
run dome_sim node tests/dome_sim_test.mjs
# b123: a kart held against a prop is lifted back within 4.5 s, on every globe, for a key-tapping driver and the rivals
run phys_leak node tests/phys_leak_test.mjs
run phys_leak_mut bash -c 'node tests/phys_leak_test.mjs --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
# b125: 12 seeds (4 missed the 5.5 s pin on Lunar New Year)
run pinned node tests/pinned_test.mjs village,workshop,easter,lny,halloween,valentine,ice,nye 12
run pinned_keep_mut bash -c 'node tests/pinned_test.mjs lny 12 --mutate-keep && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run pinned_mut bash -c 'node tests/pinned_test.mjs --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
# b93: the plain run was missing (only --mutate ran), so a real failure since b86 was never seen
run moves node tests/moves_test.mjs
run moves_mut node tests/moves_test.mjs --mutate
run perks node tests/perk_report.mjs 6 --gate
# b122: the plain run was missing here too (only the mutations ran)
run gate_rule_plain node tests/gate_rule_test.mjs
run gate_rule node tests/gate_rule_test.mjs --mutate
run gate_rule_near env MUT=near node tests/gate_rule_test.mjs --mutate
run gate_rule_passr env MUT=passr node tests/gate_rule_test.mjs --mutate
run learn_controls node tests/learn_controls.mjs
run boost node tests/boost_report.mjs
run fall_call node tests/fall_call_report.mjs
run overtake node tests/overtake_report.mjs
run fairness node tests/fairness_race.mjs
run knock_report node tests/knock_report.mjs
run hill_report node tests/hill_report.mjs
run flow python3 -I tests/flow_test.py $B/index.html $OUT/out/flow_strip.png
run pick_focus python3 -I tests/pick_focus_test.py $B/index.html
run pick_focus_mut python3 -I tests/pick_focus_test.py $B/index.html --mutate
run key_go python3 -I tests/key_go_test.py $B/
run key_go_mut python3 -I tests/key_go_test.py $B/ --mutate
# b81 speed feel (spray, floor detail, camera at speed, streaks, wind and swoosh, rhythm posts) and its all-off mutation
run speed_fx python3 -I tests/speed_fx_test.py
run speed_fx_mut python3 -I tests/speed_fx_test.py --mutate
# b82 tilt read (snow pile on the low side, tilt gauge) and its all-off mutation
run tilt_fx python3 -I tests/tilt_fx_test.py
run tilt_fx_mut python3 -I tests/tilt_fx_test.py --mutate
# b83 loose balls let go beside the road on a tilt (sources, pool, glass, culling bound, effect, whole race on vs off) and its mutation
run roll_village python3 -I tests/roll_test.py village
run roll_workshop python3 -I tests/roll_test.py workshop
run roll_halloween python3 -I tests/roll_test.py halloween
run roll_easter python3 -I tests/roll_test.py easter
run roll_mut_village python3 -I tests/roll_test.py village --mutate
run roll_mut_workshop python3 -I tests/roll_test.py workshop --mutate
run roll_mut_halloween python3 -I tests/roll_test.py halloween --mutate
run roll_mut_easter python3 -I tests/roll_test.py easter --mutate
# b90 impact feel (shake and bursts on boosts, slingshots and bumps) and its all-off mutation
run impact_fx python3 -I tests/impact_fx_test.py
run impact_fx_mut python3 -I tests/impact_fx_test.py --mutate
# b91 the Kid's eyes and shake as play
run kid_play node tests/kid_play_report.mjs 24 --gate
run kid_play_mut bash -c 'SET=show.sling:0,show.ride:0,show.boost:0,show.pass:0,show.brace:0 node tests/kid_play_report.mjs 3 --gate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run kid_play_page python3 -I tests/kid_play_page_test.py
run kid_play_page_mut bash -c 'python3 -I tests/kid_play_page_test.py --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
# b92 sparkle
run sparkle python3 -I tests/sparkle_test.py
run sparkle_mut bash -c 'python3 -I tests/sparkle_test.py --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
# b94 the Kid reads as outside the globe
run kid_outside python3 -I tests/kid_outside_test.py
run kid_outside_mut bash -c 'python3 -I tests/kid_outside_test.py --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
# b97 the Globe Shake's ceiling ride
run shake_ride node tests/shake_ride_test.mjs 4
run shake_ride_mut bash -c 'node tests/shake_ride_test.mjs 1 --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run drop_view python3 -I tests/drop_view_test.py
run drop_view_mut python3 -I tests/drop_view_test.py village --mutate
# b99 deep snow stretches on the road
# b126: 240 races, bar unchanged (80 gave a gap of 17 on workshop by chance; 240 give 14, and 5 with b125's rule off)
run snow_road_village node tests/snow_road_report.mjs 240 --gate --globes=village
run snow_road_workshop node tests/snow_road_report.mjs 240 --gate --globes=workshop
# b119: no deep snow on New Year's any more (like ice and valentine), so no snow_road_nye list
run snow_road_lny node tests/snow_road_report.mjs 240 --gate --globes=lny
run snow_road_halloween node tests/snow_road_report.mjs 240 --gate --globes=halloween
run ease_halloween node tests/globe_ease_report.mjs halloween 20 --gate
# b103 set-piece: Snow Village's toy train
run train node tests/train_test.mjs 60 --gate
run train_mut bash -c 'node tests/train_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run train_page python3 -I tests/train_page_test.py
# b104 set-piece: Lunar New Year's dragon fire
run fire node tests/fire_test.mjs 60 --gate
run fire_mut bash -c 'node tests/fire_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run fire_page python3 -I tests/fire_page_test.py
# b105 set-piece: New Year's fireworks
run works node tests/works_test.mjs 60 --gate
run works_mut bash -c 'node tests/works_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
# b119: the figure eight: the crossing in the race logic, its lamps and square on the page
run cross node tests/cross_test.mjs 24
run cross_mut node tests/cross_test.mjs 2 --mutate
run cross_page python3 -I tests/cross_page_test.py
run cross_page_mut python3 -I tests/cross_page_test.py --mutate
run works_page python3 -I tests/works_page_test.py
# b107 set-piece: Halloween's ghosts
run ghosts node tests/ghosts_test.mjs 60 --gate
run ghosts_mut bash -c 'node tests/ghosts_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run ghosts_page python3 -I tests/ghosts_page_test.py
# b108 set-piece: the ice palace's bare ice
run ice node tests/ice_test.mjs 60 --gate
run ice_mut bash -c 'node tests/ice_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run ice_page python3 -I tests/ice_page_test.py
# b109 set-piece: the workshop's conveyor belts
run belts node tests/belts_test.mjs 60 --gate
run belts_mut bash -c 'node tests/belts_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run belts_page python3 -I tests/belts_page_test.py
# b110 set-pieces: Valentine's chocolate puddles, Easter's giant eggs
run puddles node tests/puddles_test.mjs 240 --gate
run puddles_mut bash -c 'node tests/puddles_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run puddles_page python3 -I tests/puddles_page_test.py
run eggs node tests/eggs_test.mjs 60 --gate
run eggs_mut bash -c 'node tests/eggs_test.mjs 4 --gate --mutate && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
run eggs_page python3 -I tests/eggs_page_test.py
run piece_sound python3 -I tests/piece_sound_test.py
run snow_road_mut bash -c 'node tests/snow_road_report.mjs 4 --gate --mutate --globes=village && echo "FAIL mutation not caught" && exit 1; echo "PASS mutation caught"'
# b89 rolling things reach players: mean over 30 seeds against half of b84 (node), and its nothing-let-go mutation
run roll_reach node tests/roll_report.mjs --gate
run roll_reach_mut node tests/roll_report.mjs --gate --mutate
run narrator python3 -I tests/narrator_test.py
run journey python3 -I tests/journey_test.py $B/
run race_page python3 -I tests/race_page_test.py $OUT/out/race_page/
run sound python3 -I tests/sound_test.py
run audio_unlock python3 -I tests/audio_unlock_test.py
run controls python3 -I tests/controls_audit.py $OUT/out/controls.json
run knock_page python3 -I tests/knock_page.py
run teach python3 -I tests/teach_test.py
run finish python3 -I tests/finish_test.py $B/ $OUT/out/finish/
run track_stills python3 -I tests/track_stills.py $OUT/out/track_stills/
run camera_props_1 python3 -I tests/camera_props_test.py village,workshop
run camera_props_2 python3 -I tests/camera_props_test.py ice,nye
run camera_props_3 python3 -I tests/camera_props_test.py lny,valentine
run camera_props_4 python3 -I tests/camera_props_test.py easter,halloween
run ring_stills python3 -I tests/ring_stills.py $OUT/out/ring_stills/
run retired_words python3 -I tests/retired_words_test.py
run load_film python3 -I tests/load_film_test.py
run results_board python3 -I tests/results_board_test.py $OUT/out/boards/
# b121: each globe's own interior file is the approved one
run interiors_split python3 -I tools/split_interiors.py --check
# b120: the race view (size of your kart, road colour, rivals dissolve, the dive, giant things, top label)
run view python3 -I tests/view_test.py
run view_mut python3 -I tests/view_test.py --mutate
run start_view python3 -I tests/start_view_test.py
run start_view_control python3 -I tests/start_view_test.py --control
run load_film_mut python3 -I tests/load_film_test.py --mutate
run retired_words_mut python3 -I tests/retired_words_test.py --mutate
run results_board_mut python3 -I tests/results_board_test.py --mutate
run sling_knock_fx python3 -I tests/sling_knock_fx_test.py
run sling_knock_fx_mut python3 -I tests/sling_knock_fx_test.py --mutate
run load_resize python3 -I tests/load_resize_test.py
run load_resize_mut python3 -I tests/load_resize_test.py --mutate
# b79k: no prop over the Kid (every globe, held and shaking) and its mutation (kidover=0)
run kid_cover_village python3 -I tests/kid_cover_test.py village
run kid_cover_workshop python3 -I tests/kid_cover_test.py workshop
run kid_cover_ice python3 -I tests/kid_cover_test.py ice
run kid_cover_nye python3 -I tests/kid_cover_test.py nye
run kid_cover_lny python3 -I tests/kid_cover_test.py lny
run kid_cover_valentine python3 -I tests/kid_cover_test.py valentine
run kid_cover_easter python3 -I tests/kid_cover_test.py easter
run kid_cover_halloween python3 -I tests/kid_cover_test.py halloween
run kid_cover_mut python3 -I tests/kid_cover_test.py village,workshop,lny,nye held,shake --mutate
# b79w: the Kid upside down with the view (b58 check, was outside the suite)
run kid_flip python3 -I tests/kid_flip.py /tmp/kid_flip_out
# b79c: steering and GRIP held through tilts and a shake are read every frame (phone two touches, laptop keys) + mutation
run control_hold python3 -I tests/control_hold_test.py
run control_hold_mut python3 -I tests/control_hold_test.py phone,laptop --mutate
echo "=== SUITE DONE" >> $L
