package health

import (
	"slices"
)

const (
	sameSessionOverlap = 0.6
	sameSourceOverlap  = 0.9
)

func overlapShare(a, b Workout) float64 {
	start, end := a.Start, a.End
	if b.Start.After(start) {
		start = b.Start
	}
	if b.End.Before(end) {
		end = b.End
	}
	shared := end.Sub(start)
	shortest := min(a.End.Sub(a.Start), b.End.Sub(b.Start))
	if shared <= 0 || shortest <= 0 {
		return 0
	}
	return float64(shared) / float64(shortest)
}

func richness(w Workout) int {
	score := 0
	if !w.Extras.Empty() && w.RouteStatus != nil && *w.RouteStatus == RouteReady {
		score += 32
	}
	if w.RouteStatus != nil && *w.RouteStatus == RouteReady {
		score += 16
	}
	if w.HasGPS {
		score += 8
	}
	if w.Zones != nil {
		score += 4
	}
	if len(w.Splits) > 0 {
		score += 2
	}
	if w.DistanceM != nil {
		score++
	}
	return score
}

func fill[T any](dst **T, src *T) {
	if *dst == nil && src != nil {
		*dst = src
	}
}

func absorb(primary *Workout, other Workout) {
	fill(&primary.DistanceM, other.DistanceM)
	fill(&primary.Kcal, other.Kcal)
	fill(&primary.Steps, other.Steps)
	fill(&primary.AvgHR, other.AvgHR)
	fill(&primary.MaxHR, other.MaxHR)
	fill(&primary.ElevationM, other.ElevationM)
	fill(&primary.Zones, other.Zones)
	fill(&primary.ActiveSeconds, other.ActiveSeconds)
	if len(primary.Splits) == 0 {
		primary.Splits = other.Splits
	}
	if len(primary.Extras.BestEfforts) == 0 {
		primary.Extras.BestEfforts = other.Extras.BestEfforts
	}
	fill(&primary.Extras.Gear, other.Extras.Gear)
	fill(&primary.Extras.AvgCadence, other.Extras.AvgCadence)
	fill(&primary.Extras.RelativeEffort, other.Extras.RelativeEffort)
	fill(&primary.Extras.PerceivedExertion, other.Extras.PerceivedExertion)
	fill(&primary.Extras.Description, other.Extras.Description)
	if primary.DisplayName == nil || other.Extras.Description != nil {
		fill(&primary.DisplayName, other.DisplayName)
	}
}

func MergeDuplicates(list []Workout) []Workout {
	sorted := slices.Clone(list)
	slices.SortFunc(sorted, func(a, b Workout) int { return a.Start.Compare(b.Start) })
	used := make([]bool, len(sorted))
	var out []Workout
	for i := range sorted {
		if used[i] {
			continue
		}
		group := []int{i}
		end := sorted[i].End
		for j := i + 1; j < len(sorted) && sorted[j].Start.Before(end); j++ {
			if used[j] {
				continue
			}
			threshold := sameSessionOverlap
			if slices.ContainsFunc(group, func(k int) bool { return sorted[k].ConnectionID == sorted[j].ConnectionID }) {
				threshold = sameSourceOverlap
			}
			if slices.ContainsFunc(group, func(k int) bool { return overlapShare(sorted[k], sorted[j]) >= threshold }) {
				group = append(group, j)
				if sorted[j].End.After(end) {
					end = sorted[j].End
				}
			}
		}
		best := group[0]
		for _, k := range group[1:] {
			if richness(sorted[k]) > richness(sorted[best]) {
				best = k
			}
		}
		merged := sorted[best]
		merged.Members = nil
		for _, k := range group {
			used[k] = true
			merged.Members = append(merged.Members, sorted[k].ID)
			if k != best {
				absorb(&merged, sorted[k])
			}
		}
		out = append(out, merged)
	}
	slices.SortFunc(out, func(a, b Workout) int { return b.Start.Compare(a.Start) })
	return out
}
